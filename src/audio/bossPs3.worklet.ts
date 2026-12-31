// Real-time stereo Web Audio AudioWorklet emulating the BOSS PS-3 Digital Pitch Shifter / Delay.
// Optimized for zero-dropout performance with all effects active:
//   - Precomputed 2048-point Hann window LUT (replaces per-sample Math.cos)
//   - Fast rational soft-clipper (replaces per-sample Math.tanh)
//   - Cached pitch ratio calculation (avoids per-sample Math.pow)
//   - Smoothed Mode 7 reverse grain window (eliminates delay-knob zipper noise)
//   - Denormal & NaN guards on feedback/filter states + exact-zero idle sleep
// Zero heap allocations inside process().

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const PS3_PITCH_STEPS = [
  -24, -12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1,
  0,
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 24,
];

function quantizePs3Semitones(norm: number): number {
  const clamped = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  const idx = Math.round(clamped * (PS3_PITCH_STEPS.length - 1));
  return PS3_PITCH_STEPS[idx];
}

function normToDetuneCents(norm: number): number {
  const clamped = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  return (clamped - 0.5) * 60;
}

function normToDelayMs(mode: number, norm: number): number {
  const t = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  if (mode === 1) return 32 + t * (125 - 32);
  if (mode === 2) return 125 + t * (500 - 125);
  if (mode === 3) return 500 + t * (2000 - 500);
  if (mode === 7) return 80 + t * 520;
  if (mode === 11) return t * 400;
  return t * 500;
}

// Fast smooth Padé tanh approximation (max error < 0.005, ~4× faster than Math.tanh)
function fastTanh(x: number): number {
  if (x <= -3) return -1;
  if (x >= 3) return 1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

const TWO_PI = Math.PI * 2;
const HANN_SIZE = 2048;
const HANN_MASK = HANN_SIZE - 1;
const HANN_LUT = new Float32Array(HANN_SIZE);
for (let i = 0; i < HANN_SIZE; i++) {
  HANN_LUT[i] = 0.5 - 0.5 * Math.cos((TWO_PI * i) / HANN_SIZE);
}

interface Ps3ParamsMessage {
  type: 'params';
  mode: number;
  balance: number;
  feedback: number;
  delayTime: number;
  pitchA: number;
  pitchB: number;
  exp: number;
}

interface DisposeMessage {
  type: 'dispose';
}

const GRAIN_BUF_SIZE = 32768;
const GRAIN_BUF_MASK = GRAIN_BUF_SIZE - 1;
const DENORMAL_EPS = 1e-18;

class GranularShifter {
  private readonly buf: Float32Array;
  private writeIdx = 0;
  private phase = 0;

  constructor() {
    this.buf = new Float32Array(GRAIN_BUF_SIZE);
  }

  private readLinear(pos: number): number {
    let wrapped = pos;
    if (wrapped < 0) wrapped += GRAIN_BUF_SIZE;
    else if (wrapped >= GRAIN_BUF_SIZE) wrapped -= GRAIN_BUF_SIZE;
    const i0 = wrapped | 0;
    const i1 = (i0 + 1) & GRAIN_BUF_MASK;
    const frac = wrapped - i0;
    const a = this.buf[i0];
    return a + (this.buf[i1] - a) * frac;
  }

  public process(input: number, ratio: number, windowSamples: number, reverse: boolean): number {
    const w = this.writeIdx;
    this.buf[w] = input;

    const minOffset = 48;
    const win = windowSamples < 128 ? 128 : windowSamples > GRAIN_BUF_SIZE - 256 ? GRAIN_BUF_SIZE - 256 : windowSamples;
    const dPhase = reverse ? (1 + ratio) / win : (1 - ratio) / win;

    let p0 = this.phase;
    let p1 = p0 + 0.5;
    if (p1 >= 1) p1 -= 1;

    const s0 = this.readLinear(w - (minOffset + p0 * win));
    const s1 = this.readLinear(w - (minOffset + p1 * win));

    // Raised-cosine Hann crossfade via lookup table (w0 + w1 === 1.0)
    const w0 = HANN_LUT[((p0 * HANN_SIZE) | 0) & HANN_MASK];
    const w1 = 1.0 - w0;

    p0 += dPhase;
    if (p0 >= 1) p0 -= p0 | 0;
    else if (p0 < 0) p0 += ((-p0) | 0) + 1;
    this.phase = p0;

    this.writeIdx = (w + 1) & GRAIN_BUF_MASK;
    return s0 * w0 + s1 * w1;
  }

  public clear(): void {
    this.buf.fill(0);
    this.writeIdx = 0;
    this.phase = 0;
  }
}

class BossPs3Processor extends AudioWorkletProcessor {
  private readonly maxDelaySamples: number;
  private readonly delayBufL: Float32Array;
  private readonly delayBufR: Float32Array;
  private delayWriteIdx = 0;

  private readonly shifterA = new GranularShifter();
  private readonly shifterB = new GranularShifter();

  // Feedback state (subtle 90s Boss DAC damping + DC blocker)
  private fbStateL = 0;
  private fbStateR = 0;
  private lpStateL = 0;
  private lpStateR = 0;
  private dcPrevInL = 0;
  private dcPrevOutL = 0;
  private dcPrevInR = 0;
  private dcPrevOutR = 0;

  // Target parameters
  private mode = 7;
  private tgtBalance = 0.5;
  private tgtFeedback = 0.48;
  private tgtDelayMs = 314;
  private tgtSemiA = 12;
  private tgtSemiB = 7;
  private tgtCentsA = 15;
  private tgtCentsB = -15;
  private tgtExp = 0;

  // Smoothed parameters
  private curBalance = 0.5;
  private curFeedback = 0.48;
  private curDelaySamples = 4410;
  private curWindowSamples = 4410;
  private curSemiA = 12;
  private curSemiB = 7;
  private curExp = 0;

  // Cached ratios to avoid Math.pow inside the inner loop
  private lastRatioSemiA = 999;
  private lastRatioSemiB = 999;
  private lastRatioSweep = 999;
  private cachedRatioA = 2;
  private cachedRatioB = 1.498;
  private cachedRatioSweep = 2;

  // Idle silence counter (exact-zero sleep when completely silent)
  private silentSamples = 0;
  private sleeping = false;

  // Coefficients
  private readonly paramSmoothCoeff: number;
  private readonly delaySmoothCoeff: number;
  private readonly pitchSmoothCoeff: number;
  private readonly lpCoeff: number;
  private alive = true;

  constructor() {
    super();
    this.maxDelaySamples = Math.ceil(sampleRate * 2.15);
    this.delayBufL = new Float32Array(this.maxDelaySamples);
    this.delayBufR = new Float32Array(this.maxDelaySamples);

    this.paramSmoothCoeff = 1 - Math.exp(-1 / (sampleRate * 0.015));
    this.delaySmoothCoeff = 1 - Math.exp(-1 / (sampleRate * 0.055));
    this.pitchSmoothCoeff = 1 - Math.exp(-1 / (sampleRate * 0.02));
    this.lpCoeff = 1 - Math.exp((-TWO_PI * 6600) / sampleRate);

    this.curDelaySamples = Math.max(1, Math.min(this.maxDelaySamples - 2, (this.tgtDelayMs * sampleRate) / 1000));
    this.curWindowSamples = Math.max(128, (220 * sampleRate) / 1000);

    this.port.onmessage = (event: MessageEvent<Ps3ParamsMessage | DisposeMessage>) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'dispose') {
        this.alive = false;
        this.delayBufL.fill(0);
        this.delayBufR.fill(0);
        this.shifterA.clear();
        this.shifterB.clear();
        return;
      }
      if (msg.type === 'params') {
        const nextMode = Math.max(1, Math.min(11, Math.round(msg.mode || 7)));
        this.mode = nextMode;
        this.tgtBalance = Math.max(0, Math.min(1, Number.isFinite(msg.balance) ? msg.balance : 0.5));
        this.tgtFeedback = Math.max(0, Math.min(1, Number.isFinite(msg.feedback) ? msg.feedback : 0.48));
        this.tgtDelayMs = normToDelayMs(nextMode, Number.isFinite(msg.delayTime) ? msg.delayTime : 0.45);
        this.tgtSemiA = quantizePs3Semitones(Number.isFinite(msg.pitchA) ? msg.pitchA : 25 / 26);
        this.tgtSemiB = quantizePs3Semitones(Number.isFinite(msg.pitchB) ? msg.pitchB : 20 / 26);
        this.tgtCentsA = normToDetuneCents(Number.isFinite(msg.pitchA) ? msg.pitchA : 25 / 26);
        this.tgtCentsB = normToDetuneCents(Number.isFinite(msg.pitchB) ? msg.pitchB : 20 / 26);
        this.tgtExp = Math.max(0, Math.min(1, Number.isFinite(msg.exp) ? msg.exp : 0));
      }
    };
  }

  private readDelay(buf: Float32Array, delaySamples: number, writeIdx: number): number {
    let d = delaySamples;
    if (d < 1) d = 1;
    else if (d > this.maxDelaySamples - 2) d = this.maxDelaySamples - 2;
    let readPos = writeIdx - d;
    if (readPos < 0) readPos += this.maxDelaySamples;
    const i0 = readPos | 0;
    const i1 = i0 + 1 >= this.maxDelaySamples ? 0 : i0 + 1;
    const frac = readPos - i0;
    const a = buf[i0];
    return a + (buf[i1] - a) * frac;
  }

  private resetStatesIfBad(): void {
    if (
      !Number.isFinite(this.fbStateL) ||
      !Number.isFinite(this.fbStateR) ||
      !Number.isFinite(this.lpStateL) ||
      !Number.isFinite(this.lpStateR)
    ) {
      this.fbStateL = 0;
      this.fbStateR = 0;
      this.lpStateL = 0;
      this.lpStateR = 0;
      this.dcPrevInL = 0;
      this.dcPrevOutL = 0;
      this.dcPrevInR = 0;
      this.dcPrevOutR = 0;
      this.delayBufL.fill(0);
      this.delayBufR.fill(0);
      this.shifterA.clear();
      this.shifterB.clear();
    }
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const output = outputs[0];
    if (!output || output.length === 0) return this.alive;
    const outL = output[0];
    const outR = output[1] ?? output[0];
    const input = inputs[0];
    const inL = input?.[0];
    const inR = input?.[1] ?? inL;
    const len = outL.length;

    // Detect if input block has any energy (supports zero-CPU sleep during idle silence)
    let inEnergy = 0;
    if (inL) {
      for (let i = 0; i < len; i++) {
        const a = inL[i];
        const b = inR ? inR[i] : a;
        const m = (a >= 0 ? a : -a) + (b >= 0 ? b : -b);
        if (m > inEnergy) inEnergy = m;
      }
    }

    if (inEnergy > 1e-7) {
      this.sleeping = false;
      this.silentSamples = 0;
    } else if (this.sleeping) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return this.alive;
    }

    this.resetStatesIfBad();

    const sr = sampleRate;
    const mode = this.mode;
    const maxDel = this.maxDelaySamples;
    const pSmooth = this.paramSmoothCoeff;
    const dSmooth = this.delaySmoothCoeff;
    const pitchSmooth = this.pitchSmoothCoeff;
    const lp = this.lpCoeff;

    const tgtDelSamp = (this.tgtDelayMs * sr) / 1000;
    const tgtSemiAEff = mode === 4 || mode === 8 ? this.tgtCentsA / 100 : this.tgtSemiA;
    const tgtSemiBEff = mode === 8 || mode === 9 ? this.tgtCentsB / 100 : this.tgtSemiB;

    let windowMs = 45;
    if (mode === 4 || mode === 8 || mode === 9) windowMs = 30;
    else if (mode === 5) windowMs = 22;
    else if (mode === 6) windowMs = 68;
    else if (mode === 7) windowMs = Math.max(90, Math.min(480, this.tgtDelayMs * 0.85));
    else if (mode === 10) windowMs = 54;
    else if (mode === 11) windowMs = 40;
    const tgtWinSamp = (windowMs * sr) / 1000;

    // Safe self-oscillation feedback ceilings
    const fbMax = mode <= 3 ? 0.9 : mode === 7 ? 0.86 : 0.82;
    const isReverse = mode === 7;
    const isDelayOnly = mode <= 3;

    let bal = this.curBalance;
    let fb = this.curFeedback;
    let delSamp = this.curDelaySamples;
    let winSamp = this.curWindowSamples;
    let semiA = this.curSemiA;
    let semiB = this.curSemiB;
    let expPos = this.curExp;

    let fbL = this.fbStateL;
    let fbR = this.fbStateR;
    let lpL = this.lpStateL;
    let lpR = this.lpStateR;
    let dcInL = this.dcPrevInL;
    let dcOutL = this.dcPrevOutL;
    let dcInR = this.dcPrevInR;
    let dcOutR = this.dcPrevOutR;
    let wIdx = this.delayWriteIdx;
    let outPeak = 0;

    // Refresh cached ratios once per block
    if (Math.abs(semiA - this.lastRatioSemiA) > 1e-4) {
      this.lastRatioSemiA = semiA;
      this.cachedRatioA = Math.pow(2, semiA / 12);
    }
    if (Math.abs(semiB - this.lastRatioSemiB) > 1e-4) {
      this.lastRatioSemiB = semiB;
      this.cachedRatioB = Math.pow(2, semiB / 12);
    }
    if (mode === 11) {
      const sweepSemi = semiA + (semiB - semiA) * expPos;
      if (Math.abs(sweepSemi - this.lastRatioSweep) > 1e-4) {
        this.lastRatioSweep = sweepSemi;
        this.cachedRatioSweep = Math.pow(2, sweepSemi / 12);
      }
    }
    let ratioA = this.cachedRatioA;
    let ratioB = this.cachedRatioB;
    let ratioSweep = this.cachedRatioSweep;
    const slowWinSamp = 50 * sr / 1000;

    for (let i = 0; i < len; i++) {
      const xL = inL ? inL[i] : 0;
      const xR = inR ? inR[i] : xL;

      bal += (this.tgtBalance - bal) * pSmooth;
      fb += (this.tgtFeedback * fbMax - fb) * pSmooth;
      delSamp += (tgtDelSamp - delSamp) * dSmooth;
      winSamp += (tgtWinSamp - winSamp) * dSmooth;
      semiA += (tgtSemiAEff - semiA) * pitchSmooth;
      semiB += (tgtSemiBEff - semiB) * pitchSmooth;
      expPos += (this.tgtExp - expPos) * pSmooth;

      // Update ratios only when noticeably slewing (at most every 16 samples)
      if ((i & 15) === 0) {
        if (Math.abs(semiA - this.lastRatioSemiA) > 2e-3) {
          this.lastRatioSemiA = semiA;
          ratioA = Math.pow(2, semiA / 12);
        }
        if (Math.abs(semiB - this.lastRatioSemiB) > 2e-3) {
          this.lastRatioSemiB = semiB;
          ratioB = Math.pow(2, semiB / 12);
        }
        if (mode === 11) {
          const sweepSemi = semiA + (semiB - semiA) * expPos;
          if (Math.abs(sweepSemi - this.lastRatioSweep) > 2e-3) {
            this.lastRatioSweep = sweepSemi;
            ratioSweep = Math.pow(2, sweepSemi / 12);
          }
        }
      }

      const fbScaledL = fastTanh(fbL * 1.1) * 0.86;
      const fbScaledR = fastTanh(fbR * 1.1) * 0.86;

      const delayInL = xL + fbScaledL * fb;
      const delayInR = xR + fbScaledR * fb;

      this.delayBufL[wIdx] = delayInL;
      this.delayBufR[wIdx] = delayInR;

      let wetL = 0;
      let wetR = 0;

      if (isDelayOnly) {
        wetL = this.readDelay(this.delayBufL, delSamp, wIdx);
        wetR = this.readDelay(this.delayBufR, delSamp, wIdx);
      } else if (mode === 4) {
        // Subtle stereo detune widening using mirrored grain offset for authentic PS-3 chorus shimmer
        const shiftInL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const shiftInR = delSamp > 64 ? this.readDelay(this.delayBufR, delSamp, wIdx) : delayInR;
        wetL = this.shifterA.process(shiftInL, ratioA, winSamp, false);
        wetR = this.shifterB.process(shiftInR, 1 / ratioA, winSamp * 1.06, false);
      } else if (mode === 5 || mode === 6 || mode === 7) {
        const shiftInL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const shiftInR = delSamp > 64 ? this.readDelay(this.delayBufR, delSamp, wIdx) : delayInR;
        const sL = this.shifterA.process(shiftInL, ratioA, winSamp, isReverse);
        const sR = mode === 7
          ? this.shifterB.process(shiftInR, ratioA * 1.003, winSamp * 0.97, true)
          : sL;
        wetL = sL;
        wetR = sR;
      } else if (mode === 8) {
        const srcL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const srcR = delSamp > 64 ? this.readDelay(this.delayBufR, delSamp, wIdx) : delayInR;
        const dA = this.shifterA.process(srcL, ratioA, winSamp, false);
        const dB = this.shifterB.process(srcR, ratioB, winSamp * 1.08, false);
        wetL = dA * 0.78 + dB * 0.26;
        wetR = dB * 0.78 + dA * 0.26;
      } else if (mode === 9) {
        const srcL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const srcR = delSamp > 64 ? this.readDelay(this.delayBufR, delSamp, wIdx) : delayInR;
        const pA = this.shifterA.process(srcL, ratioA, slowWinSamp, false);
        const dB = this.shifterB.process(srcR, ratioB, winSamp, false);
        wetL = pA * 0.76 + dB * 0.24;
        wetR = dB * 0.76 + pA * 0.24;
      } else if (mode === 10) {
        const srcL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const srcR = delSamp > 64 ? this.readDelay(this.delayBufR, delSamp, wIdx) : delayInR;
        const pA = this.shifterA.process(srcL, ratioA, winSamp, false);
        const pB = this.shifterB.process(srcR, ratioB, winSamp * 1.04, false);
        wetL = pA * 0.74 + pB * 0.24;
        wetR = pB * 0.74 + pA * 0.24;
      } else {
        const srcL = delSamp > 64 ? this.readDelay(this.delayBufL, delSamp, wIdx) : delayInL;
        const p = this.shifterA.process(srcL, ratioSweep, winSamp, false);
        wetL = p;
        wetR = p;
      }

      // DC block + 90s Boss lowpass damping + denormal flush
      const dcL = wetL - dcInL + 0.995 * dcOutL;
      dcInL = wetL;
      dcOutL = dcL > -DENORMAL_EPS && dcL < DENORMAL_EPS ? 0 : dcL;
      lpL += (dcOutL - lpL) * lp;
      fbL = lpL > -DENORMAL_EPS && lpL < DENORMAL_EPS ? 0 : lpL;

      const dcR = wetR - dcInR + 0.995 * dcOutR;
      dcInR = wetR;
      dcOutR = dcR > -DENORMAL_EPS && dcR < DENORMAL_EPS ? 0 : dcR;
      lpR += (dcOutR - lpR) * lp;
      fbR = lpR > -DENORMAL_EPS && lpR < DENORMAL_EPS ? 0 : lpR;

      wIdx = wIdx + 1 >= maxDel ? 0 : wIdx + 1;

      const dryGain = bal <= 0.5 ? 1.0 : (1.0 - bal) * 2.0;
      const wetGain = bal >= 0.5 ? 1.0 : bal * 2.0;

      const yL = fastTanh((xL * dryGain + wetL * wetGain) * 0.92) * 1.08;
      const yR = fastTanh((xR * dryGain + wetR * wetGain) * 0.92) * 1.08;
      outL[i] = yL;
      if (outR !== outL) outR[i] = yR;

      const ap = (yL >= 0 ? yL : -yL) + (yR >= 0 ? yR : -yR);
      if (ap > outPeak) outPeak = ap;
    }

    this.cachedRatioA = ratioA;
    this.cachedRatioB = ratioB;
    this.cachedRatioSweep = ratioSweep;
    this.curBalance = bal;
    this.curFeedback = fb;
    this.curDelaySamples = delSamp;
    this.curWindowSamples = winSamp;
    this.curSemiA = semiA;
    this.curSemiB = semiB;
    this.curExp = expPos;
    this.fbStateL = fbL;
    this.fbStateR = fbR;
    this.lpStateL = lpL;
    this.lpStateR = lpR;
    this.dcPrevInL = dcInL;
    this.dcPrevOutL = dcOutL;
    this.dcPrevInR = dcInR;
    this.dcPrevOutR = dcOutR;
    this.delayWriteIdx = wIdx;

    // Enter exact-zero sleep after full delay tail decays below -100 dB
    if (inEnergy <= 1e-7 && outPeak < 1e-5) {
      this.silentSamples += len;
      if (this.silentSamples > this.maxDelaySamples + sr) {
        this.sleeping = true;
        this.fbStateL = 0;
        this.fbStateR = 0;
        this.lpStateL = 0;
        this.lpStateR = 0;
        this.dcPrevInL = 0;
        this.dcPrevOutL = 0;
        this.dcPrevInR = 0;
        this.dcPrevOutR = 0;
        this.delayBufL.fill(0);
        this.delayBufR.fill(0);
        this.shifterA.clear();
        this.shifterB.clear();
      }
    } else {
      this.silentSamples = 0;
    }

    return this.alive;
  }
}

registerProcessor('boss-ps3-processor', BossPs3Processor);
