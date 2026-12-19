import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import type { PeerMessage } from './protocol';

export type LinkStatus = 'starting' | 'waiting' | 'connecting' | 'connected' | 'offline';

export interface RoomCallbacks {
  onStatus(status: LinkStatus): void;
  onMessage(msg: PeerMessage): void;
  onConnected(): void;
  onDisconnected(): void;
  onRtt?(ms: number): void;
}

// PeerJS cloud defaults (free signalling + TURN relay), plus any extra servers from the app config.
const DEFAULT_ICE: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];

export function peerOptions(extraIce: RTCIceServer[] | null, server?: { host: string | null; port: number | null; path: string | null; key: string | null }): PeerOptions {
  const opts: PeerOptions = { debug: 0, config: { iceServers: [...DEFAULT_ICE, ...(extraIce ?? [])] } };
  if (server?.host) {
    opts.host = server.host;
    opts.secure = true;
    if (server.port) opts.port = server.port;
    if (server.path) opts.path = server.path;
    if (server.key) opts.key = server.key;
  }
  return opts;
}

/**
 * Pairs two phones that opened the same room link, with a direct WebRTC data channel.
 * The first phone claims the room's "host" id on the signalling server; the other connects to it.
 * Roles are symmetric and self-healing: if the host disappears, the guest takes over the id.
 */
export class Room {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private destroyed = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastSeen = 0;
  private hostMisses = 0;
  role: 'host' | 'guest' | null = null;
  status: LinkStatus = 'starting';

  constructor(
    private code: string,
    private opts: PeerOptions,
    private cb: RoomCallbacks,
  ) {}

  get hostId(): string {
    return `tolmacs-v1-${this.code}-host`;
  }

  get connected(): boolean {
    return Boolean(this.conn?.open);
  }

  start(): void {
    this.claimHost();
    window.addEventListener('online', this.kick);
    document.addEventListener('visibilitychange', this.onVisible);
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('online', this.kick);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.timers.forEach(clearTimeout);
    this.stopHeartbeat();
    this.conn?.close();
    this.peer?.destroy();
  }

  send(msg: PeerMessage): boolean {
    const c = this.conn;
    if (!c?.open) return false;
    try {
      c.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  /** Re-establish everything (after the phone slept, lost network, etc.). */
  kick = (): void => {
    if (this.destroyed) return;
    if (this.conn?.open) {
      this.send({ t: 'ping', ts: performance.now() });
      return;
    }
    if (!this.peer || this.peer.destroyed) this.claimHost();
    else if (this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        this.claimHost();
      }
    } else if (this.role === 'guest') this.connectToHost();
  };

  private onVisible = (): void => {
    if (document.visibilityState === 'visible') this.kick();
  };

  private setStatus(s: LinkStatus): void {
    if (this.status === s) return;
    this.status = s;
    this.cb.onStatus(s);
  }

  private schedule(fn: () => void, ms: number): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.destroyed) fn();
    }, ms);
    this.timers.add(t);
  }

  private cleanupPeer(): void {
    const p = this.peer;
    this.peer = null;
    if (p && !p.destroyed) p.destroy();
  }

  private newPeer(id?: string): Peer {
    const p = id ? new Peer(id, this.opts) : new Peer(this.opts);
    p.on('disconnected', () => {
      if (this.destroyed || this.peer !== p || p.destroyed) return;
      this.schedule(() => {
        if (this.peer === p && p.disconnected && !p.destroyed) {
          try {
            p.reconnect();
          } catch {
            /* ignore; the error handler restarts */
          }
        }
      }, 1500);
    });
    return p;
  }

  private claimHost(): void {
    this.cleanupPeer();
    if (!this.conn) this.setStatus('starting');
    const p = this.newPeer(this.hostId);
    this.peer = p;
    p.on('open', () => {
      if (this.peer !== p) return;
      this.role = 'host';
      if (!this.conn?.open) this.setStatus('waiting');
    });
    p.on('connection', (c) => {
      if (this.peer === p) this.adopt(c);
    });
    p.on('error', (err) => {
      if (this.peer !== p) return;
      const type = (err as { type?: string }).type;
      if (type === 'unavailable-id') this.becomeGuest();
      else this.retryLater();
    });
  }

  private becomeGuest(): void {
    this.cleanupPeer();
    this.role = 'guest';
    const p = this.newPeer();
    this.peer = p;
    p.on('open', () => {
      if (this.peer === p) this.connectToHost();
    });
    p.on('connection', (c) => {
      if (this.peer === p) this.adopt(c);
    });
    p.on('error', (err) => {
      if (this.peer !== p) return;
      const type = (err as { type?: string }).type;
      if (type === 'peer-unavailable') {
        // Nobody holds the host id any more: take it over (the other phone will then find us).
        this.hostMisses += 1;
        if (this.hostMisses >= 2) {
          this.hostMisses = 0;
          this.claimHost();
        } else this.schedule(() => this.connectToHost(), 1500);
      } else this.retryLater();
    });
  }

  private connectToHost(): void {
    const p = this.peer;
    if (!p || p.destroyed || p.disconnected || this.conn?.open) return;
    this.setStatus('connecting');
    const c = p.connect(this.hostId, { reliable: true, serialization: 'binary' });
    this.adopt(c);
    this.schedule(() => {
      if (!c.open && this.conn !== c && this.peer === p) {
        c.close();
        this.connectToHost();
      }
    }, 12000);
  }

  private retryLater(): void {
    if (this.conn?.open) return;
    this.setStatus('offline');
    this.schedule(() => this.claimHost(), 3000);
  }

  private adopt(c: DataConnection): void {
    c.on('open', () => {
      if (this.destroyed) return c.close();
      if (this.conn && this.conn !== c) {
        const old = this.conn;
        this.conn = null;
        old.close();
      }
      this.conn = c;
      this.hostMisses = 0;
      this.lastSeen = performance.now();
      this.setStatus('connected');
      this.startHeartbeat();
      this.cb.onConnected();
    });
    c.on('data', (raw) => {
      if (this.conn !== c) return;
      this.lastSeen = performance.now();
      const msg = raw as PeerMessage;
      if (msg?.t === 'ping') this.send({ t: 'pong', ts: msg.ts });
      else if (msg?.t === 'pong') this.cb.onRtt?.(performance.now() - msg.ts);
      else if (msg && typeof msg === 'object') this.cb.onMessage(msg);
    });
    c.on('close', () => this.handleClose(c));
    c.on('error', () => undefined);
  }

  private handleClose(c: DataConnection): void {
    if (this.conn !== c) return;
    this.conn = null;
    this.stopHeartbeat();
    try {
      c.close();
    } catch {
      /* already closed */
    }
    this.cb.onDisconnected();
    if (this.destroyed) return;
    if (this.role === 'host' && this.peer && !this.peer.destroyed) this.setStatus('waiting');
    else {
      this.setStatus('connecting');
      this.schedule(() => this.connectToHost(), 800);
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => {
      const c = this.conn;
      if (!c) return;
      if (performance.now() - this.lastSeen > 9000) {
        this.handleClose(c);
        return;
      }
      this.send({ t: 'ping', ts: performance.now() });
    }, 2000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }
}
