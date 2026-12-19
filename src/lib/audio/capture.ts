export const CAPTURE_RATE = 16000;
export const FRAME_SAMPLES = 1600; // 100 ms
export const FRAME_MS = (FRAME_SAMPLES / CAPTURE_RATE) * 1000;

export interface Frame {
  pcm: Int16Array; // 16 kHz mono
  db: number; // level in dBFS
  speech: boolean; // local voice-activity estimate
  t: number; // performance.now() at arrival
}

type FrameListener = (f: Frame) => void;

/**
 * Keeps the microphone "warm" for the whole conversation and turns it into 100 ms frames of
 * 16 kHz PCM. A simple adaptive energy detector marks frames that contain speech; it is used for
 * latency measurements (when the speaker started talking). Nothing leaves the phone unless a turn is
 * active (see conversation.ts).
 */
export class MicCapture {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private listeners = new Set<FrameListener>();
  private ring: Frame[] = [];
  private noiseDb = -55;
  level = 0; // 0..1 smoothed for UI

  get active(): boolean {
    return Boolean(this.stream);
  }

  async start(): Promise<void> {
    if (this.stream) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    let ctx: AudioContext;
    let source: MediaStreamAudioSourceNode;
    try {
      ctx = new AudioContext({ sampleRate: CAPTURE_RATE, latencyHint: 'interactive' });
      source = ctx.createMediaStreamSource(stream);
    } catch {
      // Some browsers refuse a mic source in a 16 kHz context: resample in the worklet instead.
      ctx = new AudioContext({ latencyHint: 'interactive' });
      source = ctx.createMediaStreamSource(stream);
    }
    await ctx.audioWorklet.addModule('/worklets/capture.js');
    const node = new AudioWorkletNode(ctx, 'pcm-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { targetRate: CAPTURE_RATE, frameSamples: FRAME_SAMPLES },
    });
    node.port.onmessage = (e: MessageEvent<{ pcm: ArrayBuffer; rms: number }>) => this.onFrame(e.data);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(node);
    node.connect(mute).connect(ctx.destination);
    if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined);
    this.ctx = ctx;
    this.stream = stream;
    this.node = node;
    // If the OS takes the mic away (call, other app), forget it so we can re-acquire later.
    stream.getAudioTracks()[0]?.addEventListener('ended', () => this.stop());
  }

  async resume(): Promise<void> {
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume().catch(() => undefined);
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node?.disconnect();
    this.ctx?.close().catch(() => undefined);
    this.stream = null;
    this.node = null;
    this.ctx = null;
    this.ring = [];
    this.level = 0;
  }

  onFrames(fn: FrameListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** The most recent frames (for pre-roll so the first syllable is not lost). */
  recent(ms: number): Frame[] {
    const n = Math.ceil(ms / FRAME_MS);
    return this.ring.slice(-n);
  }

  private onFrame({ pcm, rms }: { pcm: ArrayBuffer; rms: number }): void {
    const db = 20 * Math.log10(rms + 1e-9);
    // Adaptive noise floor: falls fast, rises slowly.
    if (db < this.noiseDb) this.noiseDb = this.noiseDb * 0.6 + db * 0.4;
    else this.noiseDb = Math.min(db, this.noiseDb + 0.08);
    const threshold = Math.max(this.noiseDb + 11, -50);
    const loud = db > threshold;
    const frame: Frame = { pcm: new Int16Array(pcm), db, speech: loud, t: performance.now() };
    this.level = this.level * 0.5 + Math.min(1, Math.max(0, (db + 60) / 50)) * 0.5;
    this.ring.push(frame);
    if (this.ring.length > 20) this.ring.shift();
    for (const l of this.listeners) l(frame);
  }
}
