// Sample-level model of the Synthesizer-100F voice. No Web Audio dependencies, so the same
// code runs inside the AudioWorklet and in the offline tests (tests/voice.test.ts).
//
// [VCO | NOISE | AUDIO IN] -> VCF (4-pole transistor ladder + PEAK loop) -> VCA -> HPF -> coupling
//
// Etapa 1 optimization (zero sound change): block-invariant math (Math.exp, Math.log2, Math.pow,
// mode flags) hoisted out of the per-sample loop, two-slice branchless FIR decimator, and
// trig identity for mains ripple when hum is active (skipped entirely when hum === 0).

import {
  SCHEMATIC_SPECS,
  jisATaper,
  portamentoTauSec,
  vcaGainLoaded,
  type KawaiSynthParams,
} from './kawaiParams';

export const OVERSAMPLE = 4;

export const CAL = {
  /** Sawtooth peak at the ladder, in units of 2·Vt (dossier: 8 Vpp into a 1/125 attenuator). */
  vcfDrive: 0.62,
  vcfOutGain: 2.0,
  kResidualFactory: 0.88,
  kResidualMod470: 0.12,
  kMax: 4.45,
  peakTaper: 1.35,
  /** Corner of the capacitor coupling in the PEAK loop (calibrated max for 100 Hz tracking). */
  feedbackHpHz: SCHEMATIC_SPECS.peakFbHpCalMaxHz,
  feedbackHpMinHz: SCHEMATIC_SPECS.peakFbHpMinHz,
  envIOctaves: 7,
  lfoVcfOctaves: 4,
  vcoVcfOctaves: 3,
  pedalOctaves: 4,
  lfoVcoCents: 1900,
  envVcoCents: 3600,
  delayVibCents: 200,
  delayVibDelaySec: SCHEMATIC_SPECS.delayVibDelaySec,
  delayVibFadeSec: 0.25,
  lowMinHz: 0.03,
  lowMaxHz: 1000,
  tuneRange: 7,
};

const FOOTAGE: Record<string, number> = { '64': 0.125, '32': 0.25, '16': 0.5, '8': 1, '4': 2, '2': 4 };
const TWO_PI = 2 * Math.PI;
const LN2 = Math.LN2;
const FIR_TAPS = 96;

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const pow2 = (x: number) => Math.exp(x * LN2);

/** tanh(x)/x, Padé approximation (exact limit 1 at x = 0). */
const tanhXdX = (x: number) => {
  const a = x * x;
  return ((a + 105) * a + 945) / ((15 * a + 420) * a + 945);
};

function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

export function vcoWaveSample(square: boolean, phase: number, dt: number): number {
  if (!square) return 2 * phase - 1 - polyBlep(phase, dt);
  let v = phase < 0.5 ? 1 : -1;
  v += polyBlep(phase, dt);
  let p2 = phase + 0.5;
  if (p2 >= 1) p2 -= 1;
  v -= polyBlep(p2, dt);
  return v;
}

/** Two-segment envelope generator with the panel's three modes. */
class Envelope {
  value = 0;
  private stage: 'idle' | 'attack' | 'decay' | 'hold' | 'release' = 'idle';

  trigger() {
    this.stage = 'attack';
  }

  isIdle(): boolean {
    return this.stage === 'idle' && this.value === 0;
  }

  stepPrecomp(
    gate: boolean,
    isAd: boolean,
    isAr: boolean,
    atkCoeff: number,
    decCoeff: number,
    cutCoeff: number
  ): number {
    if (!gate) {
      if (this.stage === 'attack' || this.stage === 'hold' || (this.stage === 'decay' && isAd)) {
        this.stage = 'release';
      }
    }
    const st = this.stage;
    if (st === 'idle') return 0;
    if (st === 'hold') {
      this.value = 1;
      return 1;
    }
    if (st === 'attack') {
      this.value += (1.3 - this.value) * atkCoeff;
      if (this.value >= 1) {
        this.value = 1;
        this.stage = isAr ? 'hold' : 'decay';
      }
      return this.value;
    }
    // decay or release
    const c = st === 'release' && isAd ? cutCoeff : decCoeff;
    this.value -= this.value * c;
    if (this.value < 1e-4) {
      this.value = 0;
      this.stage = 'idle';
    }
    return this.value;
  }
}

/** Windowed-sinc low-pass used to decimate from the oversampled rate. */
function decimatorKernel(taps: number, factor: number): Float64Array {
  const h = new Float64Array(taps);
  const fc = 0.45 / factor;
  let sum = 0;
  for (let i = 0; i < taps; i++) {
    const n = i - (taps - 1) / 2;
    const sinc = n === 0 ? 2 * fc : Math.sin(TWO_PI * fc * n) / (Math.PI * n);
    const w = 0.42 - 0.5 * Math.cos((TWO_PI * i) / (taps - 1)) + 0.08 * Math.cos((4 * Math.PI * i) / (taps - 1));
    h[i] = sinc * w;
    sum += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= sum;
  return h;
}

interface Held {
  id: string;
  midi: number;
}

export class KawaiVoice {
  private p: KawaiSynthParams;
  private readonly sr: number;
  private readonly osr: number;
  private readonly invSr: number;
  private readonly smooth: number;
  private readonly vcaGateCoeff: number;
  private readonly dcCoeff: number;
  private readonly cutCoeff: number;
  private readonly maxFc: number;
  private readonly piOverOsr: number;
  private readonly piOverSr: number;
  private readonly lowRatio: number;

  private held: Held[] = [];
  private bend = 0;
  private pitch = 60;
  private targetNote = 60;
  private gliding = false;

  private env1 = new Envelope();
  private env2 = new Envelope();
  private lfoPhase = 0;
  private lfoGateWas = false;
  private sinceAttackSec = 0;

  private vcoPhase = 0;
  private s1 = 0;
  private s2 = 0;
  private s3 = 0;
  private s4 = 0;
  private fbLp = 0;
  private lastExt = 0;
  private seed = 22222;

  private readonly kernel = decimatorKernel(FIR_TAPS, OVERSAMPLE);
  private readonly ring = new Float64Array(FIR_TAPS);
  private ringPos = 0;

  private logCutoff: number;
  private peak: number;
  private vcaBase: number;
  private vcaGate = 0;
  private envI: number;
  private hpS1 = 0;
  private hpS2 = 0;
  private hpLog: number;
  private dcX = 0;
  private dcY = 0;
  private mainsPhase = 0;
  private driftPhase = 0;
  private silentBlocks = 0;

  // Cached expensive per-sample math (recomputed only when exact inputs change)
  private cachedPeak = NaN;
  private cachedK = CAL.kResidualFactory;
  private cachedHpLog = NaN;
  private cachedHg = 0;
  private cachedFreqIsLow = false;
  private cachedPitch = NaN;
  private cachedTune = NaN;
  private cachedBend = NaN;
  private cachedFootageMul = NaN;
  private cachedLowBaseFreq = NaN;
  private cachedBaseFreq = 0;

  constructor(sampleRate: number, params: KawaiSynthParams) {
    this.sr = sampleRate;
    this.osr = sampleRate * OVERSAMPLE;
    this.invSr = 1 / sampleRate;
    this.smooth = 1 - Math.exp(-1 / (0.008 * sampleRate));
    this.vcaGateCoeff = 1 - Math.exp(-1 / (0.002 * sampleRate));
    this.dcCoeff = Math.exp((-TWO_PI * 4) / sampleRate);
    this.cutCoeff = 1 - Math.exp(-1 / (0.004 * sampleRate));
    this.maxFc = Math.min(20000, sampleRate * 0.45);
    this.piOverOsr = Math.PI / this.osr;
    this.piOverSr = Math.PI / sampleRate;
    this.lowRatio = CAL.lowMaxHz / CAL.lowMinHz;

    this.p = { ...params };
    this.logCutoff = Math.log2(params.cutoffHz);
    this.peak = params.peak;
    this.vcaBase = vcaGainLoaded(params.vcaInitialGain);
    this.envI = params.vcfEnvI;
    this.hpLog = Math.log2(params.hpfHz);
  }

  setParams(params: KawaiSynthParams) {
    this.p = { ...params };
  }

  setPitchBend(bipolar: number) {
    this.bend = clamp(bipolar, -1, 1);
  }

  noteOn(midi: number, id: string) {
    const legato = this.held.length > 0;
    this.held = this.held.filter((h) => h.id !== id);
    this.held.push({ id, midi });
    this.targetNote = midi;
    const mode = this.p.portamentoMode;
    this.gliding = this.p.portamentoTime > 0.005 && (mode === 'A' || legato);
    if (!legato) this.sinceAttackSec = 0;
    if (this.p.envTrigger === 'KYBD' && (!legato || mode !== 'B')) this.trigger();
    else if (!legato && this.p.envTrigger === 'LFO') {
      this.lfoPhase = 0;
      this.lfoGateWas = false;
    }
  }

  noteOff(idOrMidi: string | number) {
    const i = this.held.findIndex((h) => (typeof idOrMidi === 'string' ? h.id === idOrMidi : h.midi === idOrMidi));
    if (i < 0) return;
    this.held.splice(i, 1);
    const last = this.held[this.held.length - 1];
    if (last && last.midi !== this.targetNote) {
      this.targetNote = last.midi;
      this.gliding = this.p.portamentoTime > 0.005;
    }
  }

  allNotesOff() {
    this.held = [];
  }

  private trigger() {
    this.env1.trigger();
    this.env2.trigger();
  }

  private noise(): number {
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return x / 2147483648;
  }

  /** Renders `out.length` samples. `ext` is the external input, if one is connected. */
  process(out: Float32Array, ext?: Float32Array) {
    const p = this.p;
    const sr = this.sr;
    const osr = this.osr;
    const invSr = this.invSr;
    const smooth = this.smooth;
    const vcaGateCoeff = this.vcaGateCoeff;
    const dcCoeff = this.dcCoeff;
    const cutCoeff = this.cutCoeff;
    const maxFc = this.maxFc;
    const piOverOsr = this.piOverOsr;
    const piOverSr = this.piOverSr;
    const maxVcoFreq = sr * 0.45;

    // Hoist block-constant parameters & transcendental coefficients
    const square = p.vcoWave === 'square';
    const modSquare = p.vcfModSource === 'SQ';
    const isExpMod = p.vcfModSource === 'EXP';
    const isLfoTrig = p.envTrigger === 'LFO';
    const lfoWaveId = p.lfoWave === 'square' ? 2 : p.lfoWave === 'saw' ? 1 : 0;
    const srcId = p.source === 'VCO' ? 0 : p.source === 'NOISE' ? 1 : ext ? 2 : 3;
    const isLow = p.footage === 'LOW';
    const footageMul = isLow ? 1 : FOOTAGE[p.footage];
    const lowBaseFreq = isLow
      ? CAL.lowMinHz * Math.pow(this.lowRatio, clamp((p.tuneSemitones + CAL.tuneRange) / (2 * CAL.tuneRange), 0, 1))
      : 0;
    const vcoEnvIs1 = p.vcoEnvSource === 'ENV1';
    const vcaModIsEnv2 = p.vcaModSource === 'ENV2';

    const hum = p.mainsMode === 'clean' ? 0 : clamp(p.mainsAmount, 0, 1) * (p.mainsMode === '220v50' ? 1 : 0.7);
    const humActive = hum !== 0;
    const mainsInc = (p.mainsMode === '100v60' ? 60 : 50) * invSr;
    const driftInc = 0.17 * invSr;
    const lfoInc = clamp(p.lfoRateHz, 0.03, 50) * invSr;
    const glideTau = p.portamentoTime > 0.005 ? portamentoTauSec(p.portamentoTime) : 0;
    const glide = glideTau > 0.001 ? 1 - Math.exp(-invSr / glideTau) : 1;
    const kRes = p.topologyMode === 'mod470' ? CAL.kResidualMod470 : CAL.kResidualFactory;
    const kSpan = CAL.kMax - kRes;

    const e1IsAd = p.env1Mode === 'ad';
    const e1IsAr = p.env1Mode === 'ar';
    const e1AtkC = 1 - Math.exp(-invSr / (Math.max(SCHEMATIC_SPECS.envAttackMinSec, p.env1Attack) / 1.466));
    const e1DecC = 1 - Math.exp(-invSr / (Math.max(SCHEMATIC_SPECS.envDecayMinSec, p.env1Decay) / 3));

    const e2IsAd = p.env2Mode === 'ad';
    const e2IsAr = p.env2Mode === 'ar';
    const e2AtkC = 1 - Math.exp(-invSr / (Math.max(SCHEMATIC_SPECS.envAttackMinSec, p.env2Attack) / 1.466));
    const e2DecC = 1 - Math.exp(-invSr / (Math.max(SCHEMATIC_SPECS.envDecayMinSec, p.env2Decay) / 3));

    const targetLogCutoff = Math.log2(clamp(p.cutoffHz, 16, 20000));
    const targetPeak = clamp(p.peak, 0, 1);
    // Dynamic 10 µF + 100 kΩ(A) feedback HPF corner (0.16 Hz at min PEAK -> 4.0 Hz calibrated max).
    const fbHpHz =
      CAL.feedbackHpMinHz + (CAL.feedbackHpHz - CAL.feedbackHpMinHz) * jisATaper(targetPeak);
    const fbCoeff = 1 - Math.exp((-TWO_PI * fbHpHz) / osr);
    const targetEnvI = p.vcfEnvI;
    const targetVcaBase = vcaGainLoaded(p.vcaInitialGain);
    const targetHpLog = Math.log2(clamp(p.hpfHz, 10, 16000));

    const vcoLfoDepth = p.vcoLfo * p.vcoLfo * CAL.lfoVcoCents;
    const delayVibDepth = p.vcoDelayVib * p.vcoDelayVib * CAL.delayVibCents;
    const vcoEnvDepth = Math.pow(p.vcoEnv, 1.5) * CAL.envVcoCents;
    const vcfLfoDepth = p.vcfLfo * CAL.lfoVcfOctaves;
    const vcfExpOct = isExpMod ? p.vcfExp * CAL.pedalOctaves : 0;
    const vcoFm = isExpMod ? 0 : p.vcfExp * CAL.vcoVcfOctaves;
    const bendSemis = this.bend * 2;
    const kernel = this.kernel;
    const ring = this.ring;
    const invOs = 1 / OVERSAMPLE;
    const invVibFade = 1 / CAL.delayVibFadeSec;
    const vibDelay = CAL.delayVibDelaySec;

    // Silent fast-path: only engage when no note is held, no external input,
    // VCA & envelopes are completely idle, and HPF/DC states have decayed below -120 dB
    // for 8 consecutive blocks (~21 ms at 48 kHz / 128). Zero clicks, full tail, instant wake.
    // With mains hum on, the idle output is just the hum floor (added after the VCA),
    // so the ladder can sleep too, unless PEAK is near self-oscillation: there the
    // filter keeps ringing behind the closed VCA and must stay running.
    const canSleep =
      this.held.length === 0 &&
      (!humActive || kRes + kSpan * Math.pow(targetPeak, CAL.peakTaper) < 3.6) &&
      srcId !== 2 &&
      targetVcaBase === 0 &&
      this.vcaBase < 1e-6 &&
      this.vcaGate < 1e-6 &&
      this.env1.isIdle() &&
      this.env2.isIdle() &&
      Math.abs(this.hpS1) < 1e-6 &&
      Math.abs(this.hpS2) < 1e-6 &&
      Math.abs(this.dcY) < 1e-6 &&
      Math.abs(this.dcX) < 1e-6;

    if (canSleep) {
      if (this.silentBlocks >= 8) {
        if (this.silentBlocks === 8) {
          this.s1 = this.s2 = this.s3 = this.s4 = this.fbLp = 0;
          this.hpS1 = this.hpS2 = this.dcX = this.dcY = 0;
          ring.fill(0);
          this.ringPos = 0;
          this.silentBlocks = 9;
        }
        const blockLen = out.length;
        if (humActive) {
          for (let n = 0; n < blockLen; n++) {
            this.driftPhase += driftInc;
            this.mainsPhase += mainsInc;
            if (this.mainsPhase >= 1) this.mainsPhase -= 1;
            const w = TWO_PI * this.mainsPhase;
            const sinW = Math.sin(w);
            const ripple = 2 * sinW * Math.cos(w);
            out[n] = hum * (0.0012 * ripple + 0.0007 * sinW + 0.0004 * this.noise());
          }
        } else {
          out.fill(0);
        }
        this.lfoPhase = (this.lfoPhase + lfoInc * blockLen) % 1;
        this.lfoGateWas = false;
        this.sinceAttackSec += invSr * blockLen;
        this.logCutoff = targetLogCutoff;
        this.peak = targetPeak;
        this.envI = targetEnvI;
        this.vcaBase = 0;
        this.vcaGate = 0;
        this.hpLog = targetHpLog;
        this.pitch = this.targetNote;
        this.gliding = false;
        return;
      }
      this.silentBlocks++;
    } else {
      this.silentBlocks = 0;
    }

    for (let n = 0; n < out.length; n++) {
      this.lfoPhase += lfoInc;
      if (this.lfoPhase >= 1) this.lfoPhase -= 1;
      const ph = this.lfoPhase;
      const tri = 1 - 4 * Math.abs(ph - 0.5);
      const lfo = lfoWaveId === 2 ? (ph < 0.5 ? 1 : -1) : lfoWaveId === 1 ? 2 * ph - 1 : tri;

      const keyDown = this.held.length > 0;
      let gate = keyDown;
      if (isLfoTrig) {
        gate = keyDown && ph < 0.5;
        if (gate && !this.lfoGateWas) this.trigger();
      }
      this.lfoGateWas = gate;

      const e1 = this.env1.stepPrecomp(gate, e1IsAd, e1IsAr, e1AtkC, e1DecC, cutCoeff);
      const e2 = this.env2.stepPrecomp(gate, e2IsAd, e2IsAr, e2AtkC, e2DecC, cutCoeff);

      if (this.gliding) {
        this.pitch += (this.targetNote - this.pitch) * glide;
        if (Math.abs(this.targetNote - this.pitch) < 0.002) this.gliding = false;
      }
      if (!this.gliding) this.pitch = this.targetNote;

      this.sinceAttackSec += invSr;
      const vibFade = clamp((this.sinceAttackSec - vibDelay) * invVibFade, 0, 1);

      let sinW = 0;
      let ripple = 0;
      let humCents = 0;
      if (humActive) {
        this.driftPhase += driftInc;
        this.mainsPhase += mainsInc;
        if (this.mainsPhase >= 1) this.mainsPhase -= 1;
        const w = TWO_PI * this.mainsPhase;
        sinW = Math.sin(w);
        const cosW = Math.cos(w);
        ripple = 2 * sinW * cosW;
        humCents = hum * (2.5 * ripple + 3 * Math.sin(TWO_PI * this.driftPhase));
      }

      const vcoEnvValue = vcoEnvIs1 ? e1 : e2;
      const cents =
        lfo * vcoLfoDepth +
        tri * vibFade * delayVibDepth +
        vcoEnvValue * vcoEnvDepth +
        humCents;

      if (
        isLow !== this.cachedFreqIsLow ||
        this.pitch !== this.cachedPitch ||
        p.tuneSemitones !== this.cachedTune ||
        bendSemis !== this.cachedBend ||
        footageMul !== this.cachedFootageMul ||
        lowBaseFreq !== this.cachedLowBaseFreq
      ) {
        this.cachedFreqIsLow = isLow;
        this.cachedPitch = this.pitch;
        this.cachedTune = p.tuneSemitones;
        this.cachedBend = bendSemis;
        this.cachedFootageMul = footageMul;
        this.cachedLowBaseFreq = lowBaseFreq;
        this.cachedBaseFreq = isLow
          ? lowBaseFreq * pow2((this.pitch - 60 + bendSemis) / 12)
          : midiHz(this.pitch + p.tuneSemitones + bendSemis) * footageMul;
      }
      const freq = clamp(this.cachedBaseFreq * pow2(cents / 1200), 0.01, maxVcoFreq);
      const dt = freq / osr;

      this.logCutoff += (targetLogCutoff - this.logCutoff) * smooth;
      this.peak += (targetPeak - this.peak) * smooth;
      this.envI += (targetEnvI - this.envI) * smooth;
      this.vcaBase += (targetVcaBase - this.vcaBase) * smooth;

      const baseLog =
        this.logCutoff +
        this.envI * e1 * CAL.envIOctaves +
        lfo * vcfLfoDepth +
        vcfExpOct +
        (humActive ? hum * 0.02 * ripple : 0);
      let fixedG = 0;
      if (vcoFm === 0) fixedG = Math.tan(clamp(pow2(baseLog), 8, maxFc) * piOverOsr);

      if (this.peak !== this.cachedPeak) {
        this.cachedPeak = this.peak;
        this.cachedK = kRes + kSpan * Math.pow(this.peak, CAL.peakTaper);
      }
      const k = this.cachedK;
      const extNow = ext ? ext[n] : 0;
      const humIn = humActive ? hum * 0.0015 * (sinW + 0.6 * ripple) : 0;
      let rPos = this.ringPos;

      // ---- audio path at the oversampled rate ----
      for (let os = 0; os < OVERSAMPLE; os++) {
        this.vcoPhase += dt;
        if (this.vcoPhase >= 1) this.vcoPhase -= 1;

        let src: number;
        if (srcId === 0) {
          src = vcoWaveSample(square, this.vcoPhase, dt);
        } else if (srcId === 1) {
          src = this.noise() * 1.2;
        } else if (srcId === 2) {
          src = this.lastExt + (extNow - this.lastExt) * (os + 1) * invOs;
        } else {
          // Disconnected AUDIO_IN outputs silence (lets the VCF self-oscillate cleanly).
          src = 0;
        }

        const g =
          vcoFm === 0
            ? fixedG
            : Math.tan(clamp(pow2(baseLog + vcoWaveSample(modSquare, this.vcoPhase, dt) * vcoFm), 8, maxFc) * piOverOsr);

        const x = src * CAL.vcfDrive + this.noise() * 2e-5 + humIn;

        const fbIn = x + k * this.fbLp;
        const t0 = tanhXdX(fbIn - k * this.s4);
        const t1 = tanhXdX(this.s1);
        const t2 = tanhXdX(this.s2);
        const t3 = tanhXdX(this.s3);
        const t4 = tanhXdX(this.s4);
        const d1 = 1 / (1 + g * t1);
        const d2 = 1 / (1 + g * t2);
        const d3 = 1 / (1 + g * t3);
        const d4 = 1 / (1 + g * t4);
        const a1 = this.s1 * d1, c1 = g * t0 * d1;
        const a2 = this.s2 * d2, c2 = g * t1 * d2;
        const a3 = this.s3 * d3, c3 = g * t2 * d3;
        const a4 = this.s4 * d4, c4 = g * t3 * d4;
        const A = a4 + c4 * (a3 + c3 * (a2 + c2 * a1));
        const C = c4 * c3 * c2 * c1;
        const y4 = (A + C * fbIn) / (1 + C * k);
        const u = fbIn - k * y4;
        const y1 = a1 + c1 * u;
        const y2 = a2 + c2 * y1;
        const y3 = a3 + c3 * y2;
        this.s1 = 2 * y1 - this.s1;
        this.s2 = 2 * y2 - this.s2;
        this.s3 = 2 * y3 - this.s3;
        this.s4 = 2 * y4 - this.s4;
        this.fbLp += fbCoeff * (y4 - this.fbLp);

        if (!Number.isFinite(y4)) {
          this.s1 = this.s2 = this.s3 = this.s4 = this.fbLp = 0;
          ring[rPos] = 0;
        } else {
          ring[rPos] = y4;
        }
        if (++rPos === FIR_TAPS) rPos = 0;
      }
      this.ringPos = rPos;
      this.lastExt = extNow;

      // Branchless two-slice FIR decimation
      let y = 0;
      let ki = 0;
      for (let j = rPos; j < FIR_TAPS; j++, ki++) y += kernel[ki] * ring[j];
      for (let j = 0; j < rPos; j++, ki++) y += kernel[ki] * ring[j];

      // ---- VCA ----
      this.vcaGate += ((keyDown ? 1 : 0) - this.vcaGate) * vcaGateCoeff;
      const cv = vcaModIsEnv2 ? e2 : this.vcaGate;
      const amp = clamp(this.vcaBase + cv, 0, 1);
      const v = (Math.tanh(y * CAL.vcfOutGain * 0.7) / 0.7) * amp;

      // ---- HPF, 12 dB/oct, no resonance ----
      this.hpLog += (targetHpLog - this.hpLog) * smooth;
      if (this.hpLog !== this.cachedHpLog) {
        this.cachedHpLog = this.hpLog;
        this.cachedHg = Math.tan(Math.min(pow2(this.hpLog), maxVcoFreq) * piOverSr);
      }
      const hg = this.cachedHg;
      const R2 = 1.6;
      const hp = (v - (R2 + hg) * this.hpS1 - this.hpS2) / (1 + R2 * hg + hg * hg);
      const bp = hg * hp + this.hpS1;
      this.hpS1 = hg * hp + bp;
      const lp = hg * bp + this.hpS2;
      this.hpS2 = hg * bp + lp;

      // Output coupling capacitor.
      this.dcY = hp - this.dcX + dcCoeff * this.dcY;
      this.dcX = hp;

      out[n] = humActive
        ? this.dcY + hum * (0.0012 * ripple + 0.0007 * sinW + 0.0004 * this.noise())
        : this.dcY;
    }
  }
}
