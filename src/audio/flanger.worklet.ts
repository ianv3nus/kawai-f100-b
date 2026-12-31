// Shared stereo fractional-delay Flanger AudioWorklet with cubic Hermite interpolation.
// Eliminates the Web Audio DelayNode 128-sample (2.67 ms @ 48 kHz) minimum feedback-loop delay limit,
// allowing sub-millisecond swept comb notches down to ~0.02 ms.
// Used by:
//   - Teisco pedalboard 'flanger' (mono/linked stereo, hard/soft mode)
//   - Kawai RV-4 'FLANGER' (stereo, inverted-R triangle LFO, opposite feedback polarity)
// Zero heap allocations inside process(). Exact-zero idle sleep when silent.

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const BUF_SIZE = 8192; // >= 85 ms at 96 kHz, >= 170 ms at 48 kHz
const BUF_MASK = BUF_SIZE - 1;
const TWO_PI = Math.PI * 2;
const DENORMAL_EPS = 1e-18;
const SLEEP_IN_THRESH = 1e-5;
const SLEEP_OUT_THRESH = 1e-6;

function triWave(phase: number): number {
  if (phase < 0.25) return phase * 4;
  if (phase < 0.75) return 2 - phase * 4;
  return phase * 4 - 4;
}

// 4-point, 3rd-order Hermite interpolation on circular power-of-2 buffer
function readHermite(buf: Float32Array, pos: number): number {
  let wrapped = pos;
  while (wrapped < 0) wrapped += BUF_SIZE;
  while (wrapped >= BUF_SIZE) wrapped -= BUF_SIZE;
  const i1 = wrapped | 0;
  const t = wrapped - i1;
  const i0 = (i1 - 1) & BUF_MASK;
  const i2 = (i1 + 1) & BUF_MASK;
  const i3 = (i1 + 2) & BUF_MASK;
  const y0 = buf[i0];
  const y1 = buf[i1];
  const y2 = buf[i2];
  const y3 = buf[i3];
  const c0 = y1;
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * t + c2) * t + c1) * t + c0;
}

// Exported pure core class so offline Node tests can instantiate & verify directly without Web Audio globals.
export class FlangerCore {
  private readonly sr: number;
  private readonly smoothCoeff: number;
  private readonly sleepSamples: number;

  private readonly bufL = new Float32Array(BUF_SIZE);
  private readonly bufR = new Float32Array(BUF_SIZE);
  private writeIdx = 0;
  private dampStateL = 0;
  private dampStateR = 0;
  private dampCoeff = 0.6;

  private invertR = false;
  private lfoPhase = 0;

  // Smoothed parameters
  private rateHz = 1.0;
  private baseSec = 0.004;
  private depthSec = 0.002;
  private fbL = 0.35;
  private fbR = 0.35;
  private dry = 0.72;
  private wet = 0.62;

  // Target parameters
  private tRateHz = 1.0;
  private tBaseSec = 0.004;
  private tDepthSec = 0.002;
  private tFbL = 0.35;
  private tFbR = 0.35;
  private tDry = 0.72;
  private tWet = 0.62;

  private silentSamples = 0;
  private sleeping = false;
  private hasSnapped = false;

  constructor(sr: number) {
    this.sr = sr > 0 ? sr : 48000;
    this.smoothCoeff = 1 - Math.exp(-1 / (0.02 * this.sr));
    this.sleepSamples = Math.floor(this.sr * 0.5);
    this.setDampHz(7200);
  }

  private setDampHz(hz: number): void {
    const fc = hz < 200 ? 200 : hz > this.sr * 0.45 ? this.sr * 0.45 : hz;
    this.dampCoeff = 1 - Math.exp((-TWO_PI * fc) / this.sr);
  }

  public setParams(p: {
    rateHz: number;
    baseSec: number;
    depthSec: number;
    fbL: number;
    fbR: number;
    dry: number;
    wet: number;
    invertR: boolean;
    dampHz?: number;
  }): void {
    const r = p.rateHz > 0.01 ? (p.rateHz < 20 ? p.rateHz : 20) : 0.01;
    const maxSec = (BUF_SIZE - 8) / this.sr;
    const base = p.baseSec < 0.0001 ? 0.0001 : p.baseSec > maxSec ? maxSec : p.baseSec;
    const maxDepth = Math.max(0, Math.min(base - 0.00008, maxSec - base));
    const depth = p.depthSec < 0 ? 0 : p.depthSec > maxDepth ? maxDepth : p.depthSec;
    const fL = p.fbL < -0.92 ? -0.92 : p.fbL > 0.92 ? 0.92 : p.fbL;
    const fR = p.fbR < -0.92 ? -0.92 : p.fbR > 0.92 ? 0.92 : p.fbR;

    this.tRateHz = r;
    this.tBaseSec = base;
    this.tDepthSec = depth;
    this.tFbL = fL;
    this.tFbR = fR;
    this.tDry = p.dry;
    this.tWet = p.wet;
    this.invertR = !!p.invertR;
    if (p.dampHz !== undefined) {
      this.setDampHz(p.dampHz);
    }

    if (!this.hasSnapped) {
      this.rateHz = r;
      this.baseSec = base;
      this.depthSec = depth;
      this.fbL = fL;
      this.fbR = fR;
      this.dry = p.dry;
      this.wet = p.wet;
      this.hasSnapped = true;
    }
  }

  public isSleeping(): boolean {
    return this.sleeping;
  }

  private clearStates(): void {
    this.bufL.fill(0);
    this.bufR.fill(0);
    this.dampStateL = 0;
    this.dampStateR = 0;
  }

  public processBlock(
    inL: Float32Array,
    inR: Float32Array | null,
    outL: Float32Array,
    outR: Float32Array | null,
    frames: number
  ): void {
    let inPeak = 0;
    for (let i = 0; i < frames; i++) {
      const aL = inL[i] >= 0 ? inL[i] : -inL[i];
      if (aL > inPeak) inPeak = aL;
      if (inR) {
        const aR = inR[i] >= 0 ? inR[i] : -inR[i];
        if (aR > inPeak) inPeak = aR;
      }
    }

    const invSr = 1 / this.sr;
    const sr = this.sr;
    const cSmooth = this.smoothCoeff;
    const dampA = this.dampCoeff;
    const invertR = this.invertR;
    const maxDelaySamp = BUF_SIZE - 4;

    if (this.sleeping && inPeak < SLEEP_IN_THRESH) {
      this.rateHz = this.tRateHz;
      this.baseSec = this.tBaseSec;
      this.depthSec = this.tDepthSec;
      this.fbL = this.tFbL;
      this.fbR = this.tFbR;
      this.dry = this.tDry;
      this.wet = this.tWet;

      let p = this.lfoPhase + this.rateHz * invSr * frames;
      p -= Math.floor(p);
      this.lfoPhase = p;
      outL.fill(0, 0, frames);
      if (outR) outR.fill(0, 0, frames);
      return;
    }

    if (this.sleeping) {
      this.sleeping = false;
      this.silentSamples = 0;
    }

    const bufL = this.bufL;
    const bufR = this.bufR;
    const hasR = outR !== null;
    let w = this.writeIdx;
    let lpL = this.dampStateL;
    let lpR = this.dampStateR;
    let p = this.lfoPhase;
    let outPeak = 0;

    for (let i = 0; i < frames; i++) {
      this.rateHz += (this.tRateHz - this.rateHz) * cSmooth;
      this.baseSec += (this.tBaseSec - this.baseSec) * cSmooth;
      this.depthSec += (this.tDepthSec - this.depthSec) * cSmooth;
      this.fbL += (this.tFbL - this.fbL) * cSmooth;
      this.fbR += (this.tFbR - this.fbR) * cSmooth;
      this.dry += (this.tDry - this.dry) * cSmooth;
      this.wet += (this.tWet - this.wet) * cSmooth;

      p += this.rateHz * invSr;
      if (p >= 1) p -= 1;
      const lfoL = triWave(p);
      const lfoR = invertR ? -lfoL : lfoL;

      let dSampL = (this.baseSec + lfoL * this.depthSec) * sr;
      if (dSampL < 1) dSampL = 1;
      else if (dSampL > maxDelaySamp) dSampL = maxDelaySamp;

      // Read delayed sample BEFORE writing current input (causal, minimum 1-sample loop delay)
      const delL = readHermite(bufL, w - dSampL);
      lpL += dampA * (delL - lpL);
      if (!Number.isFinite(lpL)) lpL = 0;
      else if (lpL > -DENORMAL_EPS && lpL < DENORMAL_EPS) lpL = 0;

      const xL = inL[i];
      let wValL = xL + lpL * this.fbL;
      if (!Number.isFinite(wValL)) wValL = 0;
      bufL[w] = wValL;

      const yL = xL * this.dry + lpL * this.wet;
      outL[i] = yL;
      const absYL = yL >= 0 ? yL : -yL;
      if (absYL > outPeak) outPeak = absYL;

      if (hasR && outR) {
        let dSampR = (this.baseSec + lfoR * this.depthSec) * sr;
        if (dSampR < 1) dSampR = 1;
        else if (dSampR > maxDelaySamp) dSampR = maxDelaySamp;

        const delR = readHermite(bufR, w - dSampR);
        lpR += dampA * (delR - lpR);
        if (!Number.isFinite(lpR)) lpR = 0;
        else if (lpR > -DENORMAL_EPS && lpR < DENORMAL_EPS) lpR = 0;

        const xR = inR ? inR[i] : xL;
        let wValR = xR + lpR * this.fbR;
        if (!Number.isFinite(wValR)) wValR = 0;
        bufR[w] = wValR;

        const yR = xR * this.dry + lpR * this.wet;
        outR[i] = yR;
        const absYR = yR >= 0 ? yR : -yR;
        if (absYR > outPeak) outPeak = absYR;
      }

      w = (w + 1) & BUF_MASK;
    }

    this.writeIdx = w;
    this.dampStateL = lpL;
    this.dampStateR = lpR;
    this.lfoPhase = p;

    if (inPeak < SLEEP_IN_THRESH && outPeak < SLEEP_OUT_THRESH) {
      this.silentSamples += frames;
      if (this.silentSamples >= this.sleepSamples) {
        this.clearStates();
        this.sleeping = true;
      }
    } else {
      this.silentSamples = 0;
    }
  }
}

if (typeof AudioWorkletProcessor === 'function' && typeof registerProcessor === 'function') {
  class KawaiFlangerProcessor extends AudioWorkletProcessor {
    private readonly core: FlangerCore;
    private disposed = false;

    constructor() {
      super();
      this.core = new FlangerCore(typeof sampleRate === 'number' ? sampleRate : 48000);
      this.port.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (!m) return;
        if (m.type === 'dispose') {
          this.disposed = true;
          return;
        }
        if (m.type === 'params') {
          this.core.setParams(m);
        }
      };
    }

    public process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
      if (this.disposed) return false;
      const output = outputs[0];
      if (!output || output.length === 0) return true;
      const outL = output[0];
      const outR = output.length > 1 ? output[1] : null;
      const frames = outL.length;

      const input = inputs[0];
      if (!input || input.length === 0) {
        outL.fill(0);
        if (outR) outR.fill(0);
        return true;
      }
      const inL = input[0];
      const inR = input.length > 1 ? input[1] : null;
      this.core.processBlock(inL, inR, outL, outR, frames);
      return true;
    }
  }

  registerProcessor('kawai-flanger-processor', KawaiFlangerProcessor);
}
