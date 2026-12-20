import { TranslationSession, openSocket, parseWsData } from './base';
import { base64ToInt16, int16ToBase64, withTimeout } from '../util';

interface PalabraMessage {
  message_type?: string;
  data?: unknown;
}

interface PalabraTranscription {
  transcription_id?: string;
  text?: string;
  language?: string;
}

const CHUNK_SAMPLES = 5120; // 320 ms at 16 kHz, as Palabra recommends
const PACE_MS = 160; // backlog is drained at up to 2x real time

/**
 * Palabra real-time speech-to-speech over its streaming WebSocket.
 * Uses Delta2 (Palabra's newest simultaneous model) when both languages support it, otherwise
 * Palabra's standard pipeline. The browser only receives a single-use session token.
 */
export class PalabraSession extends TranslationSession {
  private ws: WebSocket | null = null;
  private parts: Int16Array[] = [];
  private partLen = 0;
  private queue: string[] = [];
  private lastSend = 0;
  private pacer: ReturnType<typeof setInterval> | null = null;
  private taskWaiter: { resolve: () => void; reject: (e: Error) => void } | null = null;
  private endResolve: (() => void) | null = null;

  async start(): Promise<void> {
    const s = await this.opts.api.post<{ wsUrl: string }>('/api/palabra-session');
    const ws = await openSocket(s.wsUrl, 10000);
    this.ws = ws;
    const running = new Promise<void>((resolve, reject) => {
      this.taskWaiter = { resolve, reject };
    });
    ws.onmessage = (e) => this.onMessage(parseWsData(e.data) as PalabraMessage | null);
    ws.onclose = (e) => {
      const reason = e.reason || `code ${e.code}`;
      this.taskWaiter?.reject(new Error(`Palabra closed the connection: ${reason}`));
      if (this.ready && !this.finishing && !this.closed) this.events.onError(`Palabra connection closed: ${reason}`);
      this.closed = true;
      this.endResolve?.();
      this.stopPacer();
    };
    ws.send(JSON.stringify({ message_type: 'set_task', data: this.buildTask() }));
    try {
      await withTimeout(running, 15000, 'Palabra did not start the translation in time');
    } finally {
      this.taskWaiter = null;
    }
    this.pacer = setInterval(() => this.drain(), PACE_MS);
    this.markReady();
  }

  private buildTask(): Record<string, unknown> {
    const { source, target, support, voice } = this.opts;
    const delta2 = support.palabraModel === 'delta2';
    const src = delta2 ? source.delta2!.src : source.palabra!.src!;
    const tgt = delta2 ? target.delta2!.tgt : target.palabra!.tgt!;
    const translation: Record<string, unknown> = {
      target_language: tgt,
      translate_partial_transcriptions: false,
      speech_generation: {
        voice_cloning: false,
        // Palabra's default voices per language: high = female, low = male.
        voice_id: voice === 'female' ? 'default_high' : 'default_low',
        voice_timbre_detection: {
          // 'Like the speaker': pick the high or low voice to match whoever is talking.
          enabled: voice === 'speaker',
          high_timbre_voices: ['default_high'],
          low_timbre_voices: ['default_low'],
        },
      },
    };
    if (delta2) translation.translation_model = 'delta2';
    const transcription: Record<string, unknown> = delta2
      ? { source_language: src, detectable_languages: [], diarize_speakers: false }
      : { source_language: src, segment_confirmation_silence_threshold: 0.7, sentence_splitter: { enabled: true } };
    return {
      input_stream: { content_type: 'audio', source: { type: 'ws', format: 'pcm_s16le', sample_rate: 16000, channels: 1 } },
      output_stream: { content_type: 'audio', target: { type: 'ws', format: 'pcm_s16le' } },
      pipeline: {
        transcription,
        translations: [translation],
        allowed_message_types: ['translated_transcription', 'partial_translated_transcription', 'partial_transcription', 'validated_transcription'],
      },
    };
  }

  private onMessage(msg: PalabraMessage | null): void {
    if (!msg?.message_type) return;
    let data: unknown = msg.data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch {
        /* keep string */
      }
    }
    const d = (data ?? {}) as Record<string, unknown>;
    const tr = (d.transcription ?? {}) as PalabraTranscription;
    const id = tr.transcription_id ?? 'seg';
    switch (msg.message_type) {
      case 'task_status':
        if (d.task_status === 'running') this.taskWaiter?.resolve();
        break;
      case 'partial_transcription':
        if (typeof tr.text === 'string') this.transcript.setSource(id, tr.text, false);
        this.emitTranscript();
        break;
      case 'validated_transcription':
        if (typeof tr.text === 'string') this.transcript.setSource(id, tr.text, true);
        this.emitTranscript();
        break;
      case 'partial_translated_transcription':
        if (typeof tr.text === 'string') this.transcript.setTranslation(id, tr.text, false);
        this.emitTranscript();
        break;
      case 'translated_transcription':
        if (typeof tr.text === 'string') this.transcript.setTranslation(id, tr.text, true);
        this.emitTranscript();
        break;
      case 'output_audio_data':
        if (typeof d.data === 'string') this.events.onAudio(base64ToInt16(d.data), 24000);
        break;
      case 'error': {
        const text = String(d.desc || d.message || d.reason || d.code || 'Unknown Palabra error');
        if (this.taskWaiter) this.taskWaiter.reject(new Error(`Palabra: ${text}`));
        else this.events.onError(`Palabra: ${text}`);
        break;
      }
      case 'end_of_stream':
        this.endResolve?.();
        break;
      default:
        break;
    }
  }

  protected pushAudio(pcm: Int16Array): void {
    this.parts.push(pcm);
    this.partLen += pcm.length;
    if (this.partLen >= CHUNK_SAMPLES) this.flushChunk();
  }

  private flushChunk(padTo = 0): void {
    if (this.partLen === 0) return;
    const len = Math.max(this.partLen, padTo);
    const chunk = new Int16Array(len);
    let o = 0;
    for (const p of this.parts) {
      chunk.set(p, o);
      o += p.length;
    }
    this.parts = [];
    this.partLen = 0;
    this.queue.push(JSON.stringify({ message_type: 'input_audio_data', data: { data: int16ToBase64(chunk) } }));
    if (performance.now() - this.lastSend >= PACE_MS) this.drain();
  }

  private drain(): void {
    if (!this.queue.length || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(this.queue.shift()!);
    this.lastSend = performance.now();
  }

  private stopPacer(): void {
    if (this.pacer) clearInterval(this.pacer);
    this.pacer = null;
  }

  async finish(): Promise<void> {
    if (this.closed) return;
    this.finishing = true;
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return this.close();
    // Trailing silence lets Palabra confirm the last sentence, then flush everything.
    this.pushAudio(new Int16Array(12800)); // 0.8 s
    this.flushChunk(1600);
    const drainUntil = performance.now() + 4000;
    while (this.queue.length && performance.now() < drainUntil && ws.readyState === WebSocket.OPEN) {
      this.drain();
      await new Promise((r) => setTimeout(r, 40));
    }
    const ended = new Promise<void>((resolve) => {
      this.endResolve = resolve;
    });
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ message_type: 'end_task', data: { force: false } }));
    await withTimeout(ended, 20000, 'timeout').catch(() => undefined);
    this.close();
  }

  close(): void {
    this.closed = true;
    this.finishing = true;
    this.stopPacer();
    try {
      this.ws?.close(1000, 'done');
    } catch {
      /* ignore */
    }
    this.ws = null;
  }
}
