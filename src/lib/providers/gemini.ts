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

/**
 * Gemini 4 Live Translate over the Live API (WebSocket, BidiGenerateContentConstrained).
 * One session translates one direction: audio in (16 kHz PCM, any language, auto-detected) →
 * translated speech out (24 kHz PCM) + both transcripts. It translates continuously while you
 * speak; with no speechConfig it mirrors the speaker's own voice.
 */
export class GeminiSession extends TranslationSession {
  private ws: WebSocket | null = null;
  private lastMessageAt = 0;
  private lastWasTurnComplete = true;
  private gotAnyContent = false;

  async start(): Promise<void> {
    const voice = this.opts.voiceMode === 'clone' ? null : 'Kore';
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
    this.lastMessageAt = performance.now();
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
      this.gotAnyContent = true;
      this.events.onAudio(base64ToInt16(data), rate);
    }
    if (textChanged) {
      this.gotAnyContent = true;
      this.emitTranscript();
    }
    if (sc.turnComplete) this.lastWasTurnComplete = true;
    else if (sc.modelTurn || sc.inputTranscription || sc.outputTranscription) this.lastWasTurnComplete = false;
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
    // Flush the current utterance, then wait until the model has gone quiet.
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    const started = performance.now();
    this.lastMessageAt = Math.max(this.lastMessageAt, started);
    await new Promise<void>((resolve) => {
      const tick = setInterval(() => {
        const now = performance.now();
        const idle = now - this.lastMessageAt;
        const total = now - started;
        const done =
          this.closed ||
          total > 12000 ||
          // The last sentence may still be in flight even if the previous one completed,
          // so always give the model a moment after the stream ends.
          (this.lastWasTurnComplete && idle > 1200 && total > 2500) ||
          (!this.gotAnyContent && total > 3500) ||
          idle > 4500;
        if (done) {
          clearInterval(tick);
          resolve();
        }
      }, 100);
    });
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
