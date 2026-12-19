import type { Delay, ProviderId, VoiceChoice } from './languages';

export type Voices = Record<string, VoiceChoice>;

/** Messages exchanged directly between the two phones (WebRTC data channel). */
export type PeerMessage =
  | { t: 'hello'; v: 1; deviceId: string; name: string; lang: string; provider: ProviderId; providerTs: number; delay?: Delay; delayTs?: number; speakerVoices?: Voices; speakerVoicesTs?: number }
  | { t: 'speakerVoices'; voices: Voices; ts: number }
  | { t: 'profile'; name: string; lang: string }
  | { t: 'provider'; id: ProviderId; ts: number }
  | { t: 'delay'; ms: Delay; ts: number }
  | {
      t: 'turn';
      id: string;
      phase: 'start' | 'end';
      provider: ProviderId;
      label: string;
      srcLang: string;
      tgtLang: string;
      name: string;
      metrics?: TurnMetrics;
      error?: string;
    }
  | { t: 'text'; id: string; source: string; translation: string }
  | { t: 'audio'; id: string; rate: number; pcm: ArrayBuffer }
  | { t: 'ping'; ts: number }
  | { t: 'pong'; ts: number }
  | { t: 'chime' };

export interface TurnMetrics {
  /** First local speech → first translated audio, ms. */
  firstAudioMs?: number;
  /** Stop pressed → last translated audio, ms. */
  tailMs?: number;
  /** Seconds of translated audio produced. */
  audioSec?: number;
}
