import { TranslationSession, openSocket, parseWsData } from './base';
import { ApiError } from '../api';
import { base64ToInt16, int16ToBase64, withTimeout } from '../util';

interface QwenEvent {
  type?: string;
  item_id?: string;
  delta?: string;
  transcript?: string;
  text?: string;
  previous_item_id?: string;
  item?: { id?: string; role?: string };
  error?: { message?: string; code?: string };
  code?: string;
  message?: string;
}

const DIRECT_KEY = 'tolmacs.qwenDirect';

function directAllowed(): boolean {
  const v = localStorage.getItem(DIRECT_KEY);
  if (!v) return true;
  if (v === 'ok') return true;
  const failedAt = Number(v.split(':')[1] || 0);
  return Date.now() - failedAt > 24 * 3600_000;
}

/**
 * Qwen3.8 LiveTranslate (qwen3.8-livetranslate-flash-realtime) over its Realtime WebSocket.
 * Simultaneous interpretation: server-side speech detection, translation streams while you talk.
 * Connects directly with a short-lived key when possible, else through the /api/qwen proxy.
 * Some targets (e.g. Hungarian) are text-only on Qwen: then the listener's phone speaks the text.
 */
export class QwenSession extends TranslationSession {
  private ws: WebSocket | null = null;
  private itemToSegment = new Map<string, string>();
  private finishedResolve: (() => void) | null = null;
  private pendingConfig: { resolve: () => void; reject: (e: Error) => void } | null = null;
  viaProxy = false;

  /** Vercel Hobby closes function WebSockets after 300 s; the controller ends the turn before that. */
  get maxDurationMs(): number {
    return this.viaProxy ? 280_000 : 30 * 60_000;
  }

  async start(): Promise<void> {
    let ws: WebSocket | null = null;
    if (directAllowed()) {
      try {
        const tok = await this.opts.api.post<{ wsUrl?: string; error?: string }>('/api/qwen-token');
        if (tok.wsUrl) {
          ws = await this.connect(tok.wsUrl, 6000);
          localStorage.setItem(DIRECT_KEY, 'ok');
        }
      } catch (err) {
        if (err instanceof ApiError && (err.code === 'not_configured' || err.code === 'access')) throw err;
        localStorage.setItem(DIRECT_KEY, `fail:${Date.now()}`);
        ws = null;
      }
    }
    if (!ws) {
      this.viaProxy = true;
      ws = await this.connect(this.opts.api.wsUrl('/api/qwen'), 15000);
    }
    this.ws = ws;
    try {
      await this.configure(true);
    } catch (err) {
      // Voice cloning or voice options rejected → retry with the plainest configuration.
      if (this.closed) throw err;
      this.events.onInfo?.(`Qwen: ${(err as Error).message} — retrying with default settings`);
      await this.configure(false);
    }
    this.markReady();
  }

  /** Opens the socket and waits for Qwen's session.created. */
  private async connect(url: string, timeoutMs: number): Promise<WebSocket> {
    const ws = await openSocket(url, timeoutMs);
    const created = new Promise<void>((resolve, reject) => {
      ws.onmessage = (e) => {
        const ev = parseWsData(e.data) as QwenEvent | null;
        if (!ev) return;
        if (ev.type === 'session.created') {
          ws.onmessage = (m) => this.onMessage(parseWsData(m.data) as QwenEvent | null);
          resolve();
        } else if (ev.type === 'error' || ev.code) {
          reject(new Error(ev.error?.message || ev.message || 'Qwen error'));
        }
      };
      ws.onclose = (e) => reject(new Error(e.reason || `Qwen closed the connection (code ${e.code})`));
    });
    try {
      await withTimeout(created, timeoutMs, 'Qwen did not open a session in time');
    } catch (err) {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      throw err;
    }
    ws.onclose = (e) => {
      if (this.pendingConfig) this.pendingConfig.reject(new Error(e.reason || `Qwen closed (code ${e.code})`));
      if (!this.finishing && !this.closed && this.ready) this.events.onError(`Qwen connection closed: ${e.reason || `code ${e.code}`}`);
      this.closed = true;
      this.finishedResolve?.();
    };
    return ws;
  }

  private configure(full: boolean): Promise<void> {
    const ws = this.ws!;
    const textOnly = this.opts.support.ttsFallback;
    const clone = full && this.opts.voice === 'speaker' && !textOnly;
    const session: Record<string, unknown> = {
      output_modalities: textOnly ? ['text'] : ['text', 'audio'],
      translation: { language: this.opts.target.qwen?.code ?? 'en' },
    };
    if (!textOnly && full) {
      session.audio = { output: { voice: clone ? 'default' : this.opts.voice === 'male' ? 'Harvey' : 'Tina' } };
      if (clone) {
        session.enable_voice_clone = true;
        session.voice_clone_options = { frequency: 'once' };
      }
    }
    const done = new Promise<void>((resolve, reject) => {
      this.pendingConfig = { resolve, reject };
    });
    ws.send(JSON.stringify({ event_id: `cfg_${Date.now()}`, type: 'session.update', session }));
    return withTimeout(done, 8000, 'Qwen did not accept the settings in time').finally(() => {
      this.pendingConfig = null;
    });
  }

  private segFor(itemId: string | undefined): string {
    if (!itemId) return 'misc';
    return this.itemToSegment.get(itemId) ?? itemId;
  }

  private onMessage(ev: QwenEvent | null): void {
    if (!ev?.type) return;
    switch (ev.type) {
      case 'session.updated':
        this.pendingConfig?.resolve();
        break;
      case 'error': {
        const msg = ev.error?.message || ev.message || 'Unknown Qwen error';
        if (this.pendingConfig) this.pendingConfig.reject(new Error(msg));
        else this.events.onError(`Qwen: ${msg}`);
        break;
      }
      case 'conversation.item.created':
        if (ev.item?.id && ev.item.role === 'assistant' && ev.previous_item_id) {
          this.itemToSegment.set(ev.item.id, ev.previous_item_id);
        }
        break;
      case 'conversation.item.input_audio_transcription.delta':
        if (ev.delta) {
          this.transcript.appendSource(this.segFor(ev.item_id), ev.delta);
          this.emitTranscript();
        }
        break;
      case 'conversation.item.input_audio_transcription.completed':
        if (typeof ev.transcript === 'string') {
          this.transcript.setSource(this.segFor(ev.item_id), ev.transcript, true);
          this.emitTranscript();
        }
        break;
      case 'response.audio_transcript.delta':
      case 'response.text.delta':
        if (ev.delta) {
          this.transcript.appendTranslation(this.segFor(ev.item_id), ev.delta);
          this.emitTranscript();
        }
        break;
      case 'response.audio_transcript.done':
      case 'response.text.done': {
        const text = ev.transcript ?? ev.text;
        if (typeof text === 'string') {
          this.transcript.setTranslation(this.segFor(ev.item_id), text, true);
          this.emitTranscript();
          if (this.opts.support.ttsFallback && ev.type === 'response.text.done') this.events.onSpeakText(text);
        }
        break;
      }
      case 'response.audio.delta':
        if (ev.delta) this.events.onAudio(base64ToInt16(ev.delta), 24000);
        break;
      case 'session.finished':
        this.finishedResolve?.();
        break;
      default:
        break;
    }
  }

  protected pushAudio(pcm: Int16Array): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: int16ToBase64(pcm) }));
  }

  async finish(): Promise<void> {
    if (this.closed) return;
    this.finishing = true;
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return this.close();
    const finished = new Promise<void>((resolve) => {
      this.finishedResolve = resolve;
    });
    ws.send(JSON.stringify({ event_id: `fin_${Date.now()}`, type: 'session.finish' }));
    await withTimeout(finished, 15000, 'timeout').catch(() => undefined);
    this.close();
  }

  close(): void {
    this.closed = true;
    this.finishing = true;
    try {
      this.ws?.close(1000, 'done');
    } catch {
      /* ignore */
    }
    this.ws = null;
  }
}
