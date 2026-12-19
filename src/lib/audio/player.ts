/**
 * Gap-free playback of streamed 16-bit PCM chunks (24 kHz from all three providers).
 * Chunks are scheduled back-to-back on the AudioContext clock with a small jitter buffer.
 */
export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private levelBuf = new Float32Array(512);
  /** Jitter buffer added when playback (re)starts, in seconds. */
  jitter = 0.14;

  constructor(private volume = 1) {}

  private ensure(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const gain = ctx.createGain();
      gain.gain.value = this.volume;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      gain.connect(analyser).connect(ctx.destination);
      this.ctx = ctx;
      this.gain = gain;
      this.analyser = analyser;
    }
    return this.ctx;
  }

  /** Must be called from a user gesture (iOS/Safari autoplay rules). */
  async unlock(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
    // A silent blip fully unlocks output on iOS.
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  }

  async resume(): Promise<void> {
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
  }

  enqueue(pcm: Int16Array, rate = 24000): void {
    if (pcm.length === 0) return;
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    const f32 = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) f32[i] = pcm[i] / 32768;
    const buf = ctx.createBuffer(1, f32.length, rate);
    buf.copyToChannel(f32, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.gain!);
    const now = ctx.currentTime;
    if (this.nextTime < now + 0.02) this.nextTime = now + this.jitter; // new stream or underrun
    src.start(this.nextTime);
    this.nextTime += buf.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
  }

  /** Seconds of audio still queued. */
  get pending(): number {
    if (!this.ctx) return 0;
    return Math.max(0, this.nextTime - this.ctx.currentTime);
  }

  get playing(): boolean {
    return this.pending > 0.01;
  }

  stop(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources.clear();
    this.nextTime = 0;
  }

  /** 0..1 output level for the UI. */
  level(): number {
    if (!this.analyser || !this.playing) return 0;
    this.analyser.getFloatTimeDomainData(this.levelBuf);
    let sum = 0;
    for (const v of this.levelBuf) sum += v * v;
    const rms = Math.sqrt(sum / this.levelBuf.length);
    return Math.min(1, Math.max(0, (20 * Math.log10(rms + 1e-9) + 55) / 45));
  }
}

/**
 * Gemini speaks in bursts: a phrase, then a pause while it waits for more of the speaker's words.
 * Played the moment they arrive, the phrases come out choppy. This holds the sound back until there
 * is `ms` of it, or the first part has waited `ms`, so the bursts join into fluent speech. When the
 * queue runs dry mid-turn it gathers again the same way.
 */
export class SmoothFeed {
  private held: { pcm: Int16Array; rate: number }[] = [];
  private heldSec = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private player: PcmPlayer,
    private ms: number,
  ) {}

  push(pcm: Int16Array, rate: number): void {
    // Still playing: keep it flowing.
    if (!this.held.length && this.player.playing) {
      this.player.enqueue(pcm, rate);
      return;
    }
    this.held.push({ pcm, rate });
    this.heldSec += pcm.length / rate;
    if (this.heldSec * 1000 >= this.ms) this.flush();
    else this.timer ??= setTimeout(() => this.flush(), this.ms);
  }

  /** Play whatever is held now (the turn is over, or it has waited long enough). */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    for (const h of this.held) this.player.enqueue(h.pcm, h.rate);
    this.held = [];
    this.heldSec = 0;
  }

  drop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.held = [];
    this.heldSec = 0;
  }
}

/** Phone's built-in speech synthesis — used when a model gives text only (e.g. Qwen → Hungarian). */
export const phoneVoice = {
  available(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  },
  unlock(): void {
    if (!this.available()) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    } catch {
      /* ignore */
    }
  },
  speak(text: string, lang: string): void {
    if (!this.available() || !text.trim()) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const base = lang.split('-')[0];
    const voices = speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.toLowerCase().startsWith(base));
    if (voice) u.voice = voice;
    u.rate = 1.05;
    speechSynthesis.speak(u);
  },
  get speaking(): boolean {
    return this.available() && speechSynthesis.speaking;
  },
  cancel(): void {
    if (this.available()) speechSynthesis.cancel();
  },
};
