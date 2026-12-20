import type { Language, PairSupport, VoiceChoice } from '../languages';
import type { ApiClient } from '../api';

export interface TranscriptSnapshot {
  source: string;
  translation: string;
}

export interface SessionEvents {
  /** Full current text of this turn (original + translation). */
  onTranscript(t: TranscriptSnapshot): void;
  /** Translated speech, 16-bit mono PCM. */
  onAudio(pcm: Int16Array, rate: number): void;
  onError(message: string): void;
  onInfo?(message: string): void;
}

export interface SessionOptions {
  source: Language;
  target: Language;
  support: PairSupport;
  /** Voice of the translated speech (follows the speaker: their language's voice setting). */
  voice: VoiceChoice;
  api: ApiClient;
  /** What was said just before, in the source language (DeepL uses it; it is not translated). */
  context?: string;
}

interface Segment {
  src: string;
  srcFinal: boolean;
  tr: string;
  trFinal: boolean;
}

/** Collects provider transcription/translation events into ordered segments. */
export class Transcript {
  private segs = new Map<string, Segment>();

  private get(id: string): Segment {
    let s = this.segs.get(id);
    if (!s) {
      s = { src: '', srcFinal: false, tr: '', trFinal: false };
      this.segs.set(id, s);
    }
    return s;
  }

  setSource(id: string, text: string, final: boolean): void {
    const s = this.get(id);
    if (s.srcFinal && !final) return;
    s.src = text;
    s.srcFinal = final;
    if (final) {
      // A confirmed sentence can arrive under a new id (e.g. after sentence splitting); drafts
      // that started before it are covered by it, so drop them instead of showing text twice.
      for (const [otherId, other] of this.segs) {
        if (otherId === id) break;
        if (!other.srcFinal) other.src = '';
      }
    }
  }

  appendSource(id: string, delta: string): void {
    const s = this.get(id);
    s.src += delta;
  }

  setTranslation(id: string, text: string, final: boolean): void {
    const s = this.get(id);
    if (s.trFinal && !final) return;
    s.tr = text;
    s.trFinal = final;
  }

  appendTranslation(id: string, delta: string): void {
    const s = this.get(id);
    s.tr += delta;
  }

  snapshot(): TranscriptSnapshot {
    const src: string[] = [];
    const tr: string[] = [];
    for (const s of this.segs.values()) {
      if (s.src.trim()) src.push(s.src.trim());
      if (s.tr.trim()) tr.push(s.tr.trim());
    }
    return { source: src.join(' '), translation: tr.join(' ') };
  }
}

/**
 * Common lifecycle for a translation session (one per speaking turn):
 * start() connects and configures; audio sent before the session is ready is buffered,
 * so nothing said while connecting is lost; finish() flushes the tail and waits for the
 * last translated words; close() tears down immediately.
 */
export abstract class TranslationSession {
  protected ready = false;
  protected finishing = false;
  protected closed = false;
  private backlog: Int16Array[] = [];
  protected transcript = new Transcript();
  private lastSnapshot = '';

  constructor(
    protected opts: SessionOptions,
    protected events: SessionEvents,
  ) {}

  abstract start(): Promise<void>;
  abstract finish(): Promise<void>;
  abstract close(): void;
  protected abstract pushAudio(pcm: Int16Array): void;

  sendAudio(pcm: Int16Array): void {
    if (this.closed || this.finishing) return;
    if (!this.ready) this.backlog.push(pcm);
    else this.pushAudio(pcm);
  }

  protected markReady(): void {
    this.ready = true;
    const backlog = this.backlog;
    this.backlog = [];
    this.flushBacklog(backlog);
  }

  protected flushBacklog(frames: Int16Array[]): void {
    for (const f of frames) this.pushAudio(f);
  }

  /** Text the model writes that is not meant to be read (Eleven's voice tags); providers override it. */
  protected cleanText(text: string): string {
    return text;
  }

  protected emitTranscript(): void {
    const raw = this.transcript.snapshot();
    const snap = { ...raw, source: this.cleanText(raw.source), translation: this.cleanText(raw.translation) };
    const key = snap.source + '\u0000' + snap.translation;
    if (key === this.lastSnapshot) return;
    this.lastSnapshot = key;
    this.events.onTranscript(snap);
  }
}

export function parseWsData(data: unknown): unknown {
  try {
    if (typeof data === 'string') return JSON.parse(data);
    if (data instanceof ArrayBuffer) return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
  return null;
}

export function openSocket(url: string, timeoutMs = 10000, protocols?: string[]): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = protocols ? new WebSocket(url, protocols) : new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error('Connection timed out'));
    }, timeoutMs);
    ws.onopen = () => {
      clearTimeout(timer);
      ws.onopen = null;
      ws.onerror = null;
      ws.onclose = null;
      resolve(ws);
    };
    ws.onerror = () => {
      /* onclose follows with details */
    };
    ws.onclose = (e) => {
      clearTimeout(timer);
      reject(new Error(e.reason || `Connection failed (code ${e.code})`));
    };
  });
}
