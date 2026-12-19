// AudioWorklet: microphone → mono 16-bit PCM at a target rate (default 16 kHz), in fixed frames.
// Resamples from the context rate with a 2-stage low-pass + linear interpolation.
// Posts { pcm: ArrayBuffer (Int16, little-endian), rms: number } per frame.

function lowpass(fs, f0) {
  const w0 = (2 * Math.PI * f0) / fs;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  return {
    b0: (1 - cos) / 2 / a0,
    b1: (1 - cos) / a0,
    b2: (1 - cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
    x1: 0,
    x2: 0,
    y1: 0,
    y2: 0,
  };
}

function runBiquad(f, x) {
  const y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
  f.x2 = f.x1;
  f.x1 = x;
  f.y2 = f.y1;
  f.y1 = y;
  return y;
}

class PcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.target = o.targetRate || 16000;
    this.frameSize = o.frameSamples || 1600;
    this.ratio = sampleRate / this.target;
    this.resample = Math.abs(this.ratio - 1) > 0.001;
    this.filters = this.resample && this.ratio > 1 ? [lowpass(sampleRate, this.target * 0.45), lowpass(sampleRate, this.target * 0.45)] : [];
    this.out = new Int16Array(this.frameSize);
    this.n = 0;
    this.sumSq = 0;
    this.t = 0; // position of the next output sample, in input samples, relative to the block start
    this.last = 0; // last filtered input sample of the previous block
    this.tmp = new Float32Array(128);
  }

  push(s) {
    const v = s < -1 ? -1 : s > 1 ? 1 : s;
    this.out[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
    this.sumSq += v * v;
    if (this.n === this.frameSize) {
      const rms = Math.sqrt(this.sumSq / this.frameSize);
      const buf = this.out.buffer;
      this.port.postMessage({ pcm: buf, rms }, [buf]);
      this.out = new Int16Array(this.frameSize);
      this.n = 0;
      this.sumSq = 0;
    }
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const ch0 = input[0];
    if (!ch0) return true;
    const N = ch0.length;
    if (this.tmp.length !== N) this.tmp = new Float32Array(N);
    const x = this.tmp;
    // Mix down to mono if needed, then filter.
    for (let i = 0; i < N; i++) {
      let s = ch0[i];
      if (input.length > 1) {
        for (let c = 1; c < input.length; c++) s += input[c][i];
        s /= input.length;
      }
      for (let k = 0; k < this.filters.length; k++) s = runBiquad(this.filters[k], s);
      x[i] = s;
    }
    if (!this.resample) {
      for (let i = 0; i < N; i++) this.push(x[i]);
      return true;
    }
    let t = this.t;
    // Outputs whose position falls in [N-1, N) are produced in the next block (as t-N in [-1, 0)).
    while (t < N - 1) {
      const i = Math.floor(t);
      const frac = t - i;
      const a = i < 0 ? this.last : x[i];
      const b = x[i + 1];
      this.push(a + (b - a) * frac);
      t += this.ratio;
    }
    this.t = t - N;
    this.last = x[N - 1];
    return true;
  }
}

registerProcessor('pcm-capture', PcmCapture);
