import { TranslationSession, openSocket, parseWsData } from './base';
import { base64ToInt16, int16ToBase64, withTimeout } from '../util';

interface TokenResponse {
  token: string;
  wsUrl: string;
  setup: Record<string, unknown>;
  apiVersion: string;
  model: string;
}

interface GeminiMessage {
  setupComplete?: unknown;
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] };
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    turnComplete?: boolean;
    generationComplete?: boolean;
    interrupted?: boolean;
  };
  goAway?: unknown;
  error?: { message?: string };
}

/** Loudest sample in a chunk. */
function peakOf(pcm: Int16Array): number {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const v = pcm[i] < 0 ? -pcm[i] : pcm[i];
    if (v > peak) peak = v;
  }
  return peak;
}

/** Gemini's idle filler peaks below ~100; the quietest edge of real speech is well above this. */
const SILENT_PEAK = 250;
/** After the speaker stops: how long the model must stay quiet before the turn is over. */
const QUIET_AFTER_END_MS = 1500;

/**
 * Gemini 4 Live Translate over the Live API (WebSocket, BidiGenerateContentConstrained).
 * One session translates one direction: audio in (16 kHz PCM, any language, auto-detected) →
 * translated speech out (24 kHz PCM) + both transcripts. It translates continuously while you
 * speak; with no speechConfig it mirrors the speaker's own voice.
 *
 * The model streams audio in real time for as long as the session is open, sending silent
 * 250 ms chunks whenever it has nothing to say, and it never sends turnComplete. So "has it
 * finished?" is judged by the last real content (speech or transcript text), and silent chunks
 * are not forwarded at all.
 */
export class GeminiSession extends TranslationSession {
  private ws: WebSocket | null = null;
  private lastContentAt = 0;
  private gotAnyContent = false;
  private turnCompleteAt = 0;

  async start(): Promise<void> {
    // Preset voices from Google's library; without one the model mirrors the speaker's voice.
    const voice = this.opts.voice === 'speaker' ? null : this.opts.voice === 'male' ? 'Charon' : 'Kore';
    const tok = await this.opts.api.post<TokenResponse>('/api/gemini-token', { target: this.opts.target.gemini, voice });
    const ws = await openSocket(tok.wsUrl, 10000);
    this.ws = ws;
    const setupDone = new Promise<void>((resolve, reject) => {
      ws.onmessage = (e) => {
        const msg = parseWsData(e.data) as GeminiMessage | null;
        if (!msg) return;
        if (msg.setupComplete !== undefined) resolve();
        this.onMessage(msg);
      };
      ws.onclose = (e) => {
        const reason = e.reason || `code ${e.code}`;
        if (!this.ready) reject(new Error(`Gemini refused the session: ${reason}`));
        else if (!this.finishing && !this.closed) this.events.onError(`Gemini connection closed: ${reason}`);
        this.closed = true;
      };
    });
    ws.send(JSON.stringify({ setup: tok.setup }));
    await withTimeout(setupDone, 10000, 'Gemini did not confirm the session in time');
    this.markReady();
  }

  private onMessage(msg: GeminiMessage): void {
    const now = performance.now();
    if (msg.error?.message) this.events.onError(`Gemini: ${msg.error.message}`);
    const sc = msg.serverContent;
    if (!sc) return;
    let textChanged = false;
    if (sc.inputTranscription?.text) {
      this.transcript.appendSource('turn', sc.inputTranscription.text);
      textChanged = true;
    }
    if (sc.outputTranscription?.text) {
      this.transcript.appendTranslation('turn', sc.outputTranscription.text);
      textChanged = true;
    }
    for (const part of sc.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data;
      if (!data) continue;
      const rate = Number(/rate=(\d+)/.exec(part.inlineData?.mimeType ?? '')?.[1] ?? 24000);
      const pcm = base64ToInt16(data);
      if (peakOf(pcm) < SILENT_PEAK) continue; // idle filler: nothing to play, not a sign of life
      this.gotAnyContent = true;
      this.lastContentAt = now;
      this.events.onAudio(pcm, rate);
    }
    if (textChanged) {
      this.gotAnyContent = true;
      this.lastContentAt = now;
      this.emitTranscript();
    }
    if (sc.turnComplete && this.finishing) this.turnCompleteAt = now;
  }

  protected pushAudio(pcm: Int16Array): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ realtimeInput: { audio: { data: int16ToBase64(pcm), mimeType: 'audio/pcm;rate=16000' } } }));
  }

  async finish(): Promise<void> {
    if (this.closed) return;
    this.finishing = true;
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return this.close();
    // The model only moves on while audio keeps arriving: after the last word it needs to hear a
    // pause, or that word is never translated. So keep streaming silence in real time, as if the
    // speaker paused, until the model has gone quiet. The last words reach its transcript ~0.5 s
    // after they are spoken and its speech ~1 s later; each counts as content, so a 1.5 s lull
    // means it is done.
    const silence = JSON.stringify({ realtimeInput: { audio: { data: int16ToBase64(new Int16Array(1600)), mimeType: 'audio/pcm;rate=16000' } } });
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const tick = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(silence);
        const now = performance.now();
        const idle = now - Math.max(this.lastContentAt, started);
        const total = now - started;
        const done =
          this.closed ||
          total > 12000 ||
          (this.turnCompleteAt > 0 && now - this.turnCompleteAt > 300) ||
          (this.gotAnyContent ? idle > QUIET_AFTER_END_MS : total > 3000);
        if (done) {
          clearInterval(tick);
          resolve();
        }
      }, 100);
    });
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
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
