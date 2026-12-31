// Shared stereo allpass Phaser AudioWorklet (2nd-order RBJ allpass cascade + LFO + per-sample feedback).
// Eliminates the Web Audio BiquadFilter -> Gain -> BiquadFilter feedback cycle that the spec silences.
// Used by:
//   - Teisco pedalboard 'phaser' (6 stages, mono/linked stereo, modern/vintage)
//   - Kawai RV-4 'PHASER' (4 stages, inverted-R stereo LFO)
//   - Kawai RV-4 'BI_PHASE' (8 stages, dual sine + triangle LFO, inverted-R stereo)
// Zero heap allocations inside process(). Exact-zero idle sleep when silent.

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const TWO_PI = Math.PI * 2;
const MAX_STAGES = 8;
const DENORMAL_EPS = 1e-18;
const SLEEP_IN_THRESH = 1e-5;
const SLEEP_OUT_THRESH = 1e-6;
const SIN_LUT_SIZE = 2048;
const SIN_LUT_MASK = SIN_LUT_SIZE - 1;
const SIN_LUT_SCALE = SIN_LUT_SIZE / TWO_PI;
const SIN_LUT = new Float32Array(SIN_LUT_SIZE);
for (let i = 0; i < SIN_LUT_SIZE; i++) {
  SIN_LUT[i] = Math.sin((TWO_PI * i) / SIN_LUT_SIZE);
}
const QUARTER_LUT = SIN_LUT_SIZE >> 2;

function fastSinNorm(rad: number): number {
  const idxF = rad * SIN_LUT_SCALE;
  const idx0 = Math.floor(idxF);
  const frac = idxF - idx0;
  const i0 = idx0 & SIN_LUT_MASK;
  const i1 = (i0 + 1) & SIN_LUT_MASK;
  const a = SIN_LUT[i0];
  return a + (SIN_LUT[i1] - a) * frac;
}

function fastCosNorm(rad: number): number {
  const idxF = rad * SIN_LUT_SCALE + QUARTER_LUT;
  const idx0 = Math.floor(idxF);
  const frac = idxF - idx0;
  const i0 = idx0 & SIN_LUT_MASK;
  const i1 = (i0 + 1) & SIN_LUT_MASK;
  const a = SIN_LUT[i0];
  return a + (SIN_LUT[i1] - a) * frac;
}

// Triangle wave in [-1, 1] for phase in [0, 1)
function triWave(phase: number): number {
  if (phase < 0.25) return phase * 4;
  if (phase < 0.75) return 2 - phase * 4;
  return phase * 4 - 4;
}

// Exported pure core class so offline Node tests can instantiate & verify directly without Web Audio globals.
export class PhaserCore {
  private readonly sr: number;
  private readonly maxFreq: number;
  private readonly smoothCoeff: number;
  private readonly sleepSamples: number;

  // Preallocated DF-II-T states (2 per stage per channel)
  private readonly z1L = new Float64Array(MAX_STAGES);
  private readonly z2L = new Float64Array(MAX_STAGES);
  private readonly z1R = new Float64Array(MAX_STAGES);
  private readonly z2R = new Float64Array(MAX_STAGES);
  private fbStateL = 0;
  private fbStateR = 0;

  // Topology & config
  private stages = 4;
  private biPhase = false;
  private invertR = false;

  // Current smoothed parameters
  private rateHz = 1.0;
  private rate2Hz = 0.7;
  private depthHz = 300;
  private depth2Hz = 255;
  private feedback = 0.4;
  private q = 1.0;
  private baseStartL = 880;
  private baseStartR = 960;
  private baseStep = 240;
  private dry = 0.0;
  private wet = 1.0;

  // Target parameters
  private tRateHz = 1.0;
  private tRate2Hz = 0.7;
  private tDepthHz = 300;
  private tDepth2Hz = 255;
  private tFeedback = 0.4;
  private tQ = 1.0;
  private tBaseStartL = 880;
  private tBaseStartR = 960;
  private tBaseStep = 240;
  private tDry = 0.0;
  private tWet = 1.0;

  // LFO phases in [0, 1)
  private lfoPhase1 = 0;
  private lfoPhase2 = 0;

  // Sleep tracking
  private silentSamples = 0;
  private sleeping = false;
  private hasSnapped = false;

  constructor(sr: number) {
    this.sr = sr > 0 ? sr : 48000;
    this.maxFreq = this.sr * 0.45;
    this.smoothCoeff = 1 - Math.exp(-1 / (0.02 * this.sr));
    this.sleepSamples = Math.floor(this.sr * 0.5);
  }

  public setParams(p: {
    stages: number;
    biPhase: boolean;
    invertR: boolean;
    rateHz: number;
    rate2Hz?: number;
    depthHz: number;
    depth2Hz?: number;
    feedback: number;
    q: number;
    baseStartL: number;
    baseStartR: number;
    baseStep: number;
    dry: number;
    wet: number;
  }): void {
    const newStages = p.stages < 1 ? 1 : p.stages > MAX_STAGES ? MAX_STAGES : p.stages | 0;
    if (newStages !== this.stages) {
      // Clear newly activated or unused states to prevent stale transients
      for (let i = Math.min(newStages, this.stages); i < MAX_STAGES; i++) {
        this.z1L[i] = 0;
        this.z2L[i] = 0;
        this.z1R[i] = 0;
        this.z2R[i] = 0;
      }
      this.stages = newStages;
    }
    this.biPhase = !!p.biPhase;
    this.invertR = !!p.invertR;

    const r1 = p.rateHz > 0.01 ? (p.rateHz < 20 ? p.rateHz : 20) : 0.01;
    const r2 = p.rate2Hz !== undefined ? (p.rate2Hz > 0.01 ? (p.rate2Hz < 20 ? p.rate2Hz : 20) : 0.01) : r1 * 0.62 + 0.08;
    const d1 = p.depthHz >= 0 ? p.depthHz : 0;
    const d2 = p.depth2Hz !== undefined ? (p.depth2Hz >= 0 ? p.depth2Hz : 0) : d1 * 0.85;
    const fb = p.feedback < -0.92 ? -0.92 : p.feedback > 0.92 ? 0.92 : p.feedback;
    const q = p.q > 0.1 ? (p.q < 12 ? p.q : 12) : 0.1;

    this.tRateHz = r1;
    this.tRate2Hz = r2;
    this.tDepthHz = d1;
    this.tDepth2Hz = d2;
    this.tFeedback = fb;
    this.tQ = q;
    this.tBaseStartL = p.baseStartL;
    this.tBaseStartR = p.baseStartR;
    this.tBaseStep = p.baseStep;
    this.tDry = p.dry;
    this.tWet = p.wet;

    if (!this.hasSnapped) {
      this.rateHz = r1;
      this.rate2Hz = r2;
      this.depthHz = d1;
      this.depth2Hz = d2;
      this.feedback = fb;
      this.q = q;
      this.baseStartL = p.baseStartL;
      this.baseStartR = p.baseStartR;
      this.baseStep = p.baseStep;
      this.dry = p.dry;
      this.wet = p.wet;
      this.hasSnapped = true;
    }
  }

  public isSleeping(): boolean {
    return this.sleeping;
  }

  private clearStates(): void {
    this.z1L.fill(0);
    this.z2L.fill(0);
    this.z1R.fill(0);
    this.z2R.fill(0);
    this.fbStateL = 0;
    this.fbStateR = 0;
  }

  public processBlock(
    inL: Float32Array,
    inR: Float32Array | null,
    outL: Float32Array,
    outR: Float32Array | null,
    frames: number
  ): void {
    // Fast scan input energy for idle sleep wake/maintain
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
    const cSmooth = this.smoothCoeff;
    const stages = this.stages;
    const biPhase = this.biPhase;
    const invertR = this.invertR;
    const maxFreq = this.maxFreq;
    const omegaScale = TWO_PI * invSr;

    if (this.sleeping && inPeak < SLEEP_IN_THRESH) {
      // Snap params silently while asleep so wake has no sweep
      this.rateHz = this.tRateHz;
      this.rate2Hz = this.tRate2Hz;
      this.depthHz = this.tDepthHz;
      this.depth2Hz = this.tDepth2Hz;
      this.feedback = this.tFeedback;
      this.q = this.tQ;
      this.baseStartL = this.tBaseStartL;
      this.baseStartR = this.tBaseStartR;
      this.baseStep = this.tBaseStep;
      this.dry = this.tDry;
      this.wet = this.tWet;

      let p1 = this.lfoPhase1 + this.rateHz * invSr * frames;
      p1 -= Math.floor(p1);
      this.lfoPhase1 = p1;
      if (biPhase) {
        let p2 = this.lfoPhase2 + this.rate2Hz * invSr * frames;
        p2 -= Math.floor(p2);
        this.lfoPhase2 = p2;
      }
      outL.fill(0, 0, frames);
      if (outR) outR.fill(0, 0, frames);
      return;
    }

    if (this.sleeping) {
      this.sleeping = false;
      this.silentSamples = 0;
    }

    const hasR = outR !== null;
    let outPeak = 0;
    let p1 = this.lfoPhase1;
    let p2 = this.lfoPhase2;
    let fbL = this.fbStateL;
    let fbR = this.fbStateR;

    const z1L = this.z1L;
    const z2L = this.z2L;
    const z1R = this.z1R;
    const z2R = this.z2R;

    for (let i = 0; i < frames; i++) {
      this.rateHz += (this.tRateHz - this.rateHz) * cSmooth;
      this.rate2Hz += (this.tRate2Hz - this.rate2Hz) * cSmooth;
      this.depthHz += (this.tDepthHz - this.depthHz) * cSmooth;
      this.depth2Hz += (this.tDepth2Hz - this.depth2Hz) * cSmooth;
      this.feedback += (this.tFeedback - this.feedback) * cSmooth;
      this.q += (this.tQ - this.q) * cSmooth;
      this.baseStartL += (this.tBaseStartL - this.baseStartL) * cSmooth;
      this.baseStartR += (this.tBaseStartR - this.baseStartR) * cSmooth;
      this.baseStep += (this.tBaseStep - this.baseStep) * cSmooth;
      this.dry += (this.tDry - this.dry) * cSmooth;
      this.wet += (this.tWet - this.wet) * cSmooth;

      p1 += this.rateHz * invSr;
      if (p1 >= 1) p1 -= 1;
      const lfo1 = fastSinNorm(p1 * TWO_PI);

      let lfo2 = 0;
      if (biPhase) {
        p2 += this.rate2Hz * invSr;
        if (p2 >= 1) p2 -= 1;
        lfo2 = triWave(p2);
      }

      const mod1L = lfo1 * this.depthHz;
      const mod2L = lfo2 * this.depth2Hz;
      const mod1R = invertR ? -mod1L : mod1L;
      const mod2R = invertR ? -mod2L : mod2L;
      const invTwoQ = 0.5 / this.q;

      // Left channel
      const xInL = inL[i];
      let sigL = xInL + fbL * this.feedback;
      for (let s = 0; s < stages; s++) {
        let fc = this.baseStartL + s * this.baseStep + (biPhase && s >= 4 ? mod2L : mod1L);
        if (fc < 40) fc = 40;
        else if (fc > maxFreq) fc = maxFreq;
        const w0 = fc * omegaScale;
        const alpha = fastSinNorm(w0) * invTwoQ;
        const invA0 = 1 / (1 + alpha);
        const c = (1 - alpha) * invA0;
        const d = -2 * fastCosNorm(w0) * invA0;

        const y = c * sigL + z1L[s];
        z1L[s] = d * sigL + z2L[s] - d * y;
        z2L[s] = sigL - c * y;
        sigL = y;
      }
      if (!Number.isFinite(sigL)) {
        sigL = 0;
        this.clearStates();
      } else if (sigL > -DENORMAL_EPS && sigL < DENORMAL_EPS) {
        sigL = 0;
      }
      fbL = sigL;
      const yOutL = xInL * this.dry + sigL * this.wet;
      outL[i] = yOutL;
      const absYL = yOutL >= 0 ? yOutL : -yOutL;
      if (absYL > outPeak) outPeak = absYL;

      // Right channel
      if (hasR && outR) {
        const xInR = inR ? inR[i] : xInL;
        let sigR = xInR + fbR * this.feedback;
        for (let s = 0; s < stages; s++) {
          let fc = this.baseStartR + s * this.baseStep + (biPhase && s >= 4 ? mod2R : mod1R);
          if (fc < 40) fc = 40;
          else if (fc > maxFreq) fc = maxFreq;
          const w0 = fc * omegaScale;
          const alpha = fastSinNorm(w0) * invTwoQ;
          const invA0 = 1 / (1 + alpha);
          const c = (1 - alpha) * invA0;
          const d = -2 * fastCosNorm(w0) * invA0;

          const y = c * sigR + z1R[s];
          z1R[s] = d * sigR + z2R[s] - d * y;
          z2R[s] = sigR - c * y;
          sigR = y;
        }
        if (!Number.isFinite(sigR)) {
          sigR = 0;
          this.clearStates();
        } else if (sigR > -DENORMAL_EPS && sigR < DENORMAL_EPS) {
          sigR = 0;
        }
        fbR = sigR;
        const yOutR = xInR * this.dry + sigR * this.wet;
        outR[i] = yOutR;
        const absYR = yOutR >= 0 ? yOutR : -yOutR;
        if (absYR > outPeak) outPeak = absYR;
      }
    }

    // Flush tiny denormals in states at block boundary
    for (let s = 0; s < stages; s++) {
      if (z1L[s] > -DENORMAL_EPS && z1L[s] < DENORMAL_EPS) z1L[s] = 0;
      if (z2L[s] > -DENORMAL_EPS && z2L[s] < DENORMAL_EPS) z2L[s] = 0;
      if (z1R[s] > -DENORMAL_EPS && z1R[s] < DENORMAL_EPS) z1R[s] = 0;
      if (z2R[s] > -DENORMAL_EPS && z2R[s] < DENORMAL_EPS) z2R[s] = 0;
    }

    this.lfoPhase1 = p1;
    this.lfoPhase2 = p2;
    this.fbStateL = fbL;
    this.fbStateR = fbR;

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
  class KawaiPhaserProcessor extends AudioWorkletProcessor {
    private readonly core: PhaserCore;
    private disposed = false;

    constructor() {
      super();
      this.core = new PhaserCore(typeof sampleRate === 'number' ? sampleRate : 48000);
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

  registerProcessor('kawai-phaser-processor', KawaiPhaserProcessor);
}
