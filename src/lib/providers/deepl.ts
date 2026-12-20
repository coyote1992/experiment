import { TranslationSession, openSocket, parseWsData } from './base';
import { int16ToBase64, sleep } from '../util';
import { ApiError } from '../api';

/**
 * The DeepL model: three specialists one after the other, none of them an assistant.
 *
 *  1. While you talk, the microphone streams to ElevenLabs' realtime speech recognition (Scribe),
 *     which writes down what you say (the words appear as you speak).
 *  2. When you tap Done, the turn is committed, and the finished text goes to our server, which has
 *     DeepL translate it (DeepL can only translate: it cannot answer a question instead)…
 *  3. …and streams it back spoken by Eleven v4 Turbo, in the voice set for the speaker.
 *
 * The browser talks to Scribe directly with a single-use token from our server; the DeepL and
 * ElevenLabs keys never leave the server (api/scribe-token.ts, api/deepl-speak.ts).
 */

interface Minted {
  token: string;
  wsUrl: string;
  model: string;
}

interface ScribeMessage {
  message_type?: string;
  text?: string;
  error?: string;
}

interface Spoken {
  translation?: string;
  translateMs?: number;
}

const RATE = 16000;
const OUT_RATE = 24000;

export class DeepLSession extends TranslationSession {
  private ws: WebSocket | null = null;
  /** What Scribe has committed so far (it also commits by itself during a very long turn). */
  private heard: string[] = [];
  private partial = '';
  private committed: (() => void) | null = null;
  private abort = new AbortController();
  maxDurationMs = 9 * 60_000;

  async start(): Promise<void> {
    const minted = await this.opts.api.post<Minted>('/api/scribe-token', {});
    const query = new URLSearchParams({
      model_id: minted.model,
      audio_format: 'pcm_16000',
      // The turn ends when the speaker taps Done, not when Scribe hears a pause.
      commit_strategy: 'manual',
      language_code: this.opts.source.id,
      token: minted.token,
    });
    const ws = await openSocket(`${minted.wsUrl}?${query}`, 10000);
    if (this.closed) {
      ws.close(1000, 'cancelled');
      return;
    }
    this.ws = ws;
    await new Promise<void>((resolve) => {
      // session_started confirms it; if that is slow the socket is already usable, so go ahead.
      const timer = setTimeout(resolve, 2000);
      ws.onmessage = (m) => {
        const e = parseWsData(m.data) as ScribeMessage | null;
        if (e?.message_type === 'session_started') {
          clearTimeout(timer);
          resolve();
        } else this.onMessage(e);
      };
    });
    ws.onmessage = (m) => this.onMessage(parseWsData(m.data) as ScribeMessage | null);
    ws.onclose = (c) => {
      if (!this.finishing && !this.closed) this.events.onError(`Eleven speech recognition closed: ${c.reason || `code ${c.code}`}`);
      this.ws = null;
      this.committed?.();
    };
    this.markReady();
  }

  private onMessage(e: ScribeMessage | null): void {
    const type = e?.message_type ?? '';
    if (type === 'partial_transcript') {
      this.partial = e?.text ?? '';
      this.showHeard(false);
    } else if (type === 'committed_transcript') {
      if (e?.text?.trim()) this.heard.push(e.text.trim());
      this.partial = '';
      this.showHeard(false);
      this.committed?.();
    } else if (e?.error || /error|exceeded|throttled|limited|overflow|exhausted|invalid|insufficient|unaccepted/.test(type)) {
      // Committing when Scribe has nothing more (or too little audio) is harmless at the end of a turn.
      if (this.finishing && /insufficient|commit/i.test(`${type} ${e?.error ?? ''}`)) {
        this.committed?.();
        return;
      }
      this.events.onError(`Eleven speech recognition: ${e?.error || type}`);
    }
  }

  private heardText(): string {
    return [...this.heard, this.partial].join(' ').replace(/\s+/g, ' ').trim();
  }

  private showHeard(final: boolean): void {
    this.transcript.setSource('s', this.heardText(), final);
    this.emitTranscript();
  }

  protected pushAudio(pcm: Int16Array): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: int16ToBase64(pcm), commit: false, sample_rate: RATE }));
  }

  async finish(): Promise<void> {
    if (this.closed) return;
    this.finishing = true;
    const ws = this.ws;
    if (ws?.readyState === WebSocket.OPEN) {
      // Done: Scribe writes down the rest of the turn.
      const committed = new Promise<void>((r) => (this.committed = r));
      ws.send(JSON.stringify({ message_type: 'input_audio_chunk', audio_base_64: '', commit: true, sample_rate: RATE }));
      await Promise.race([committed, sleep(5000)]);
      this.committed = null;
      try {
        ws.close(1000, 'done');
      } catch {
        /* ignore */
      }
      this.ws = null;
    }
    const text = this.heardText();
    this.showHeard(true);
    if (text && !this.closed) await this.speak(text);
    this.close();
  }

  /** DeepL translates the turn and Eleven speaks it; the sound plays as it arrives. */
  private async speak(text: string): Promise<void> {
    const { source, target, voice, context } = this.opts;
    let res: Response;
    try {
      res = await this.opts.api.stream('/api/deepl-speak', { text, from: source.id, to: target.id, voice, context }, this.abort.signal);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      // The translation may have worked even if the voice did not: show it anyway.
      const translation = err instanceof ApiError ? (err.data as Spoken | undefined)?.translation : undefined;
      if (translation) {
        this.transcript.setTranslation('t', translation, true);
        this.emitTranscript();
      }
      this.events.onError((err as Error).message);
      return;
    }
    const reader = res.body!.getReader();
    // The body is one line of JSON (the translation), then raw 16-bit PCM at 24 kHz.
    let head: Uint8Array | null = new Uint8Array(0);
    let odd: number | null = null;
    for (;;) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch {
        break;
      }
      if (chunk.done) break;
      if (this.closed) {
        void reader.cancel();
        break;
      }
      let bytes = chunk.value;
      if (head) {
        const joined: Uint8Array = new Uint8Array(head.length + bytes.length);
        joined.set(head);
        joined.set(bytes, head.length);
        const newline = joined.indexOf(10);
        if (newline < 0) {
          head = joined;
          continue;
        }
        const info = JSON.parse(new TextDecoder().decode(joined.subarray(0, newline))) as Spoken;
        this.transcript.setTranslation('t', info.translation ?? '', true);
        this.emitTranscript();
        head = null;
        bytes = joined.subarray(newline + 1);
      }
      if (odd !== null) {
        const withOdd = new Uint8Array(bytes.length + 1);
        withOdd[0] = odd;
        withOdd.set(bytes, 1);
        bytes = withOdd;
        odd = null;
      }
      const samples = bytes.length >> 1;
      if (bytes.length & 1) odd = bytes[bytes.length - 1];
      if (!samples) continue;
      const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
      const pcm = new Int16Array(samples);
      for (let i = 0; i < samples; i++) pcm[i] = view.getInt16(i * 2, true);
      this.events.onAudio(pcm, OUT_RATE);
    }
  }

  close(): void {
    this.closed = true;
    this.finishing = true;
    this.abort.abort();
    try {
      this.ws?.close(1000, 'done');
    } catch {
      /* ignore */
    }
    this.ws = null;
  }
}
