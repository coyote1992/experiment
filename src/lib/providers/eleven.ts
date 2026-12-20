import { TranslationSession, openSocket, parseWsData } from './base';
import { base64ToInt16, int16ToBase64, resampleInt16, sleep, uid } from '../util';
import type { ApiClient } from '../api';
import { elevenCode, type AutoSettings, type Language } from '../languages';

/**
 * ElevenLabs "Eleven Realtime" (v1 Max): a speech-to-speech voice agent — it hears, thinks and
 * speaks in one model. It speaks OpenAI's Realtime API protocol over a WebSocket. The session is
 * configured on our server when the short-lived secret is minted (api/eleven-session.ts); the
 * browser authenticates with it the way OpenAI's own SDK does in a browser (WebSocket subprotocol).
 *
 * Audio in must be 24 kHz 16-bit PCM (we capture at 16 kHz and resample); audio out is 24 kHz.
 * Event names follow OpenAI's Realtime API; the older beta names are accepted too.
 */

interface Minted {
  secret: string;
  wsUrl: string;
  model: string;
  voice: string;
}

interface RtEvent {
  type?: string;
  delta?: string;
  transcript?: string;
  item_id?: string;
  response_id?: string;
  response?: { id?: string; status?: string; status_details?: { error?: { message?: string }; reason?: string } };
  error?: { message?: string; code?: string; type?: string };
}

const IN_RATE = 24000;
const OUT_RATE = 24000;

const AUDIO_DELTA = new Set(['response.output_audio.delta', 'response.audio.delta']);
const TEXT_DELTA = new Set(['response.output_audio_transcript.delta', 'response.audio_transcript.delta', 'response.output_text.delta', 'response.text.delta']);
const TEXT_DONE = new Set(['response.output_audio_transcript.done', 'response.audio_transcript.done']);
const HEARD_DELTA = 'conversation.item.input_audio_transcription.delta';
const HEARD_DONE = 'conversation.item.input_audio_transcription.completed';

/** Mint a session on our server, open the WebSocket and wait for the session to be confirmed. */
async function connect(api: ApiClient, body: Record<string, unknown>, onEvent: (e: RtEvent) => void): Promise<WebSocket> {
  const minted = await api.post<Minted>('/api/eleven-session', body);
  const ws = await openSocket(minted.wsUrl, 10000, ['realtime', `openai-insecure-api-key.${minted.secret}`]);
  await new Promise<void>((resolve, reject) => {
    // session.created confirms it; if that is slow the socket is already usable, so go ahead.
    const timer = setTimeout(resolve, 2500);
    ws.onmessage = (m) => {
      const e = parseWsData(m.data) as RtEvent | null;
      if (!e) return;
      if (e.type === 'session.created' || e.type === 'session.updated') {
        clearTimeout(timer);
        resolve();
      } else if (e.type === 'error') {
        clearTimeout(timer);
        reject(new Error(e.error?.message || 'Eleven refused the session'));
      } else onEvent(e);
    };
    ws.onclose = (c) => {
      clearTimeout(timer);
      reject(new Error(c.reason || `Eleven closed the connection (code ${c.code})`));
    };
  });
  ws.onmessage = (m) => {
    const e = parseWsData(m.data) as RtEvent | null;
    if (e) onEvent(e);
  };
  return ws;
}

/**
 * Eleven's voice (v4) takes expressive tags in the text it speaks, such as "[happy]" or "[laughs]",
 * and the model writes them into its transcript. They are not words, so the captions leave them out
 * (also a tag still being written at the end of a streaming transcript).
 */
export function stripTags(text: string): string {
  return text
    .replace(/\[[^[\]\n]{0,40}\]/g, ' ')
    .replace(/\[[^[\]\n]{0,40}$/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ ([,.!?;:…])/g, '$1')
    .trim();
}

function sendPcm(ws: WebSocket | null, pcm16k: Int16Array): void {
  if (ws?.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: int16ToBase64(resampleInt16(pcm16k, 16000, IN_RATE)) }));
}

function failure(e: RtEvent): string | undefined {
  if (e.response?.status !== 'failed') return undefined;
  return e.response.status_details?.error?.message || e.response.status_details?.reason || 'the reply failed';
}

/**
 * Tap to talk: one session per turn, one direction. The voice streams in while the person talks,
 * but the model is told not to answer on its own (create_response off); at Done the app commits the
 * turn and asks for the reply, which is then spoken as fast as the model can.
 */
export class ElevenSession extends TranslationSession {
  private ws: WebSocket | null = null;
  private asked = false;
  private ours: string | null = null;
  private replied: (() => void) | null = null;
  maxDurationMs = 9 * 60_000;

  async start(): Promise<void> {
    const { source, target, voice } = this.opts;
    const ws = await connect(
      this.opts.api,
      {
        mode: 'tap',
        langs: [
          { code: elevenCode(source), name: source.name },
          { code: elevenCode(target), name: target.name },
        ],
        voice,
        hint: elevenCode(source),
      },
      (e) => this.onEvent(e),
    );
    this.ws = ws;
    if (this.closed) return this.close();
    ws.onclose = (c) => {
      if (!this.finishing && !this.closed) this.events.onError(`Eleven connection closed: ${c.reason || `code ${c.code}`}`);
      this.closed = true;
      this.replied?.();
    };
    this.markReady();
  }

  private onEvent(e: RtEvent): void {
    const type = e.type ?? '';
    if (AUDIO_DELTA.has(type)) {
      if (e.delta) this.events.onAudio(base64ToInt16(e.delta), OUT_RATE);
    } else if (TEXT_DELTA.has(type)) {
      if (e.delta) {
        this.transcript.appendTranslation(e.response_id ?? 'out', e.delta);
        this.emitTranscript();
      }
    } else if (TEXT_DONE.has(type)) {
      if (typeof e.transcript === 'string') {
        this.transcript.setTranslation(e.response_id ?? 'out', e.transcript, true);
        this.emitTranscript();
      }
    } else if (type === HEARD_DELTA) {
      if (e.delta) {
        this.transcript.appendSource(`in:${e.item_id ?? ''}`, e.delta);
        this.emitTranscript();
      }
    } else if (type === HEARD_DONE) {
      if (typeof e.transcript === 'string') {
        this.transcript.setSource(`in:${e.item_id ?? ''}`, e.transcript, true);
        this.emitTranscript();
      }
    } else if (type === 'response.created') {
      if (this.asked && !this.ours) this.ours = e.response?.id ?? 'any';
    } else if (type === 'response.done') {
      const failed = failure(e);
      if (failed) this.events.onError(`Eleven: ${failed}`);
      if (this.ours && (this.ours === 'any' || e.response?.id === this.ours)) this.replied?.();
    } else if (type === 'error') {
      const text = `${e.error?.code ?? ''} ${e.error?.message ?? ''}`;
      // Committing an empty buffer (the model had already taken every word) is harmless.
      if (this.finishing && /buffer|empty|commit/i.test(text)) return;
      this.events.onError(`Eleven: ${e.error?.message || 'unknown error'}`);
    }
  }

  protected pushAudio(pcm: Int16Array): void {
    sendPcm(this.ws, pcm);
  }

  protected cleanText(text: string): string {
    return stripTags(text);
  }

  async finish(): Promise<void> {
    if (this.closed) return;
    this.finishing = true;
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return this.close();
    const replied = new Promise<void>((r) => (this.replied = r));
    this.asked = true;
    // The turn is over: hand everything heard to the model and ask for the translation now.
    ws.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
    ws.send(JSON.stringify({ type: 'response.create' }));
    const started = performance.now();
    await Promise.race([
      replied,
      sleep(30000),
      // No reply started within 8 s: nothing is coming.
      (async () => {
        while (!this.ours && !this.closed && performance.now() - started < 8000) await sleep(100);
        if (!this.ours) return;
        await new Promise(() => undefined);
      })(),
    ]);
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

export type AutoState = 'listening' | 'hearing' | 'translating';

export interface AutoEvents {
  onState(state: AutoState): void;
  /** The model decided someone finished a turn: their words are item `itemId`. */
  onTurn(itemId: string): void;
  /** What the model heard for that turn (speech recognition). */
  onHeard(itemId: string, text: string, final: boolean): void;
  /** The model starts its translation of the oldest turn not yet answered. */
  onReply(replyId: string): void;
  onTranslation(replyId: string, text: string, final: boolean): void;
  onAudio(replyId: string, pcm: Int16Array, rate: number): void;
  onReplyDone(replyId: string, error?: string): void;
  onError(message: string): void;
  /** The connection ended without us closing it. */
  onClosed(reason: string): void;
}

/**
 * Eleven Auto (one phone, hands-free): one session for the whole conversation and both
 * directions. The model's own turn detection decides when someone has finished; it then says the
 * translation into the other language. Everything is set when the session starts, so a change of
 * settings means a new session.
 */
export class ElevenAuto {
  private ws: WebSocket | null = null;
  private closed = false;
  private reply = '';
  private texts = new Map<string, string>();
  private heard = new Map<string, string>();

  constructor(
    private api: ApiClient,
    private langs: [Language, Language],
    private settings: AutoSettings,
    private events: AutoEvents,
  ) {}

  async start(): Promise<void> {
    const [a, b] = this.langs;
    const s = this.settings;
    const ws = await connect(
      this.api,
      {
        mode: 'auto',
        langs: [
          { code: elevenCode(a), name: a.name },
          { code: elevenCode(b), name: b.name },
        ],
        voice: s.voice,
        hint: elevenCode(s.hint === 'other' ? b : a),
        turn: { eagerness: s.eagerness },
      },
      (e) => this.onEvent(e),
    );
    if (this.closed) {
      ws.close(1000, 'stopped');
      return;
    }
    this.ws = ws;
    ws.onclose = (c) => {
      const expected = this.closed;
      this.closed = true;
      this.ws = null;
      if (!expected) this.events.onClosed(c.reason || `code ${c.code}`);
    };
  }

  /** Microphone audio (16 kHz), streamed continuously. */
  send(pcm: Int16Array): void {
    sendPcm(this.ws, pcm);
  }

  private onEvent(e: RtEvent): void {
    const type = e.type ?? '';
    const ev = this.events;
    if (AUDIO_DELTA.has(type)) {
      if (e.delta) ev.onAudio(e.response_id ?? this.reply, base64ToInt16(e.delta), OUT_RATE);
    } else if (TEXT_DELTA.has(type)) {
      if (!e.delta) return;
      const id = e.response_id ?? this.reply;
      const text = (this.texts.get(id) ?? '') + e.delta;
      this.texts.set(id, text);
      ev.onTranslation(id, stripTags(text), false);
    } else if (TEXT_DONE.has(type)) {
      const id = e.response_id ?? this.reply;
      if (typeof e.transcript === 'string') {
        this.texts.set(id, e.transcript);
        ev.onTranslation(id, stripTags(e.transcript), true);
      }
    } else if (type === HEARD_DELTA) {
      if (!e.delta || !e.item_id) return;
      const text = (this.heard.get(e.item_id) ?? '') + e.delta;
      this.heard.set(e.item_id, text);
      ev.onHeard(e.item_id, stripTags(text), false);
    } else if (type === HEARD_DONE) {
      if (e.item_id && typeof e.transcript === 'string') ev.onHeard(e.item_id, stripTags(e.transcript), true);
    } else if (type === 'input_audio_buffer.speech_started') {
      ev.onState('hearing');
    } else if (type === 'input_audio_buffer.speech_stopped') {
      ev.onState('translating');
    } else if (type === 'input_audio_buffer.committed') {
      ev.onTurn(e.item_id ?? uid());
    } else if (type === 'response.created') {
      this.reply = e.response?.id ?? uid();
      ev.onReply(this.reply);
    } else if (type === 'response.done') {
      ev.onReplyDone(e.response?.id ?? this.reply, failure(e));
      ev.onState('listening');
    } else if (type === 'error') {
      ev.onError(`Eleven: ${e.error?.message || 'unknown error'}`);
    }
  }

  close(): void {
    this.closed = true;
    try {
      this.ws?.close(1000, 'stopped');
    } catch {
      /* ignore */
    }
    this.ws = null;
  }
}
