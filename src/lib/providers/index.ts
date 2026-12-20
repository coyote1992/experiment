import type { ProviderId } from '../languages';
import { TranslationSession, type SessionEvents, type SessionOptions } from './base';
import { GeminiSession } from './gemini';
import { ElevenSession } from './eleven';
import { DeepLSession } from './deepl';
import { resampleInt16 } from '../util';

/** "Connection test" provider: no AI — sends your own voice to the other phone, slightly delayed. */
class EchoSession extends TranslationSession {
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private seconds = 0;

  async start(): Promise<void> {
    await new Promise((r) => setTimeout(r, 250));
    this.transcript.setSource('t', '(connection test — no translation)', true);
    this.emitTranscript();
    this.markReady();
  }

  protected pushAudio(pcm: Int16Array): void {
    const out = resampleInt16(pcm, 16000, 24000);
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.closed) this.events.onAudio(out, 24000);
    }, 300);
    this.timers.add(t);
    this.seconds += pcm.length / 16000;
    this.transcript.setTranslation('t', `(test audio ${this.seconds.toFixed(1)} s)`, false);
    this.emitTranscript();
  }

  async finish(): Promise<void> {
    this.finishing = true;
    await new Promise((r) => setTimeout(r, 450));
    this.close();
  }

  close(): void {
    this.closed = true;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }
}

export function createSession(provider: ProviderId, opts: SessionOptions, events: SessionEvents): TranslationSession {
  switch (provider) {
    case 'gemini':
      return new GeminiSession(opts, events);
    case 'eleven':
    case 'eleven-auto': // two phones and the practice partner take turns: tap mode
      return new ElevenSession(opts, events);
    case 'deepl':
      return new DeepLSession(opts, events);
    default:
      return new EchoSession(opts, events);
  }
}

export type { TranslationSession };
