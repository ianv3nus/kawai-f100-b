// Real-time Web Audio DSP chain implementing all Teisco Mini Pedals plus El Jefe PS3 (BOSS PS-3).
// Rebuilds only the specific slot whose pedal id changes so knob drags and footswitches never cut audio.

import type { PedalSlotState, TeiscoPedalId } from './teiscoPedals';

const CURVE_CACHE = new Map<string, Float32Array<ArrayBuffer>>();
const MAX_CURVE_CACHE = 96;
let curveCacheHits = 0;
let curveCacheMisses = 0;

function cacheSet(key: string, curve: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  if (CURVE_CACHE.size >= MAX_CURVE_CACHE) {
    const oldest = CURVE_CACHE.keys().next().value;
    if (oldest !== undefined) CURVE_CACHE.delete(oldest);
  }
  CURVE_CACHE.set(key, curve);
  return curve;
}

function makeSoftClipCurve(amount: number, bias = 0, samples = 512): Float32Array<ArrayBuffer> {
  const key = `soft:${samples}:${Math.round(amount * 20)}:${Math.round(bias * 40)}`;
  const hit = CURVE_CACHE.get(key);
  if (hit) {
    curveCacheHits++;
    return hit;
  }
  curveCacheMisses++;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const k = Math.max(0.5, amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const shifted = x + bias * 0.38;
    const y = Math.tanh(shifted * k) / Math.tanh(k);
    const y0 = Math.tanh(bias * 0.38 * k) / Math.tanh(k);
    curve[i] = Math.max(-1, Math.min(1, y - y0 * 0.65));
  }
  return cacheSet(key, curve);
}

// Small-signal derivative of makeSoftClipCurve(k, bias=0) at x = 0.
function softClipSmallSignalGain(amount: number): number {
  const k = Math.max(0.5, amount);
  return k / Math.tanh(k);
}

function makeVelcroFuzzCurve(drive: number, samples = 512): Float32Array<ArrayBuffer> {
  const key = `fuzz:${samples}:${Math.round(drive * 30)}`;
  const hit = CURVE_CACHE.get(key);
  if (hit) {
    curveCacheHits++;
    return hit;
  }
  curveCacheMisses++;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const gate = 0.025 + (1 - drive) * 0.065;
  const k = 4 + drive * 26;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const ax = Math.abs(x);
    // Smooth raised-gate transition prevents digital crackle pops at gate threshold
    let gateGain = 1;
    if (ax < gate) {
      gateGain = 0.14;
    } else if (ax < gate * 1.8) {
      const t = (ax - gate) / (gate * 0.8);
      gateGain = 0.14 + 0.86 * (t * t * (3 - 2 * t));
    }
    const sign = x >= 0 ? 1 : -1;
    const eff = x + sign * 0.04;
    const asym = x > 0 ? Math.tanh(eff * k) : Math.tanh(eff * k * 0.78) * 0.92;
    curve[i] = asym * gateGain;
  }
  return cacheSet(key, curve);
}

function makeMetalClipCurve(drive: number, samples = 512): Float32Array<ArrayBuffer> {
  const key = `metal:${samples}:${Math.round(drive * 30)}`;
  const hit = CURVE_CACHE.get(key);
  if (hit) {
    curveCacheHits++;
    return hit;
  }
  curveCacheMisses++;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const k = 6 + drive * 36;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const hard = Math.tanh(x * k);
    const diode = x > 0 ? Math.min(0.86, hard * 1.15) : Math.max(-0.96, hard * 1.05);
    curve[i] = diode;
  }
  return cacheSet(key, curve);
}

function makeOctaveRectifierCurve(samples = 512): Float32Array<ArrayBuffer> {
  const key = `rect:${samples}`;
  const hit = CURVE_CACHE.get(key);
  if (hit) {
    curveCacheHits++;
    return hit;
  }
  curveCacheMisses++;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Full-wave rectifier doubles frequency for authentic Foxx Tone Machine upper octave
    const y = Math.tanh(Math.abs(x) * 4.2);
    curve[i] = y;
    sum += y;
  }
  // Remove DC bias completely so switching OCTAVE live never thumps
  const mean = sum / samples;
  for (let i = 0; i < samples; i++) {
    curve[i] = (curve[i] - mean) * 1.45;
  }
  return cacheSet(key, curve);
}

function makePlexiCurve(drive: number, muscle: boolean, samples = 512): Float32Array<ArrayBuffer> {
  const key = `plexi:${samples}:${Math.round(drive * 28)}:${muscle ? 1 : 0}`;
  const hit = CURVE_CACHE.get(key);
  if (hit) {
    curveCacheHits++;
    return hit;
  }
  curveCacheMisses++;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  const k = (muscle ? 7.5 : 4.2) + drive * (muscle ? 22 : 14);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    const asym = x >= 0 ? Math.tanh(x * k * 1.08) * 0.94 : Math.tanh(x * k * 0.86) * 0.88;
    curve[i] = asym;
  }
  return cacheSet(key, curve);
}

interface BuiltEffect {
  id: Exclude<TeiscoPedalId, 'none'>;
  update: (slot: PedalSlotState, now: number, commit: boolean) => void;
  dispose: () => void;
}

class PedalSlotDsp {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private readonly fxIn: GainNode;
  private readonly fxOut: GainNode;
  private readonly dryGain: GainNode;
  private readonly wetGain: GainNode;
  // Asymmetric clipping curves leave a DC offset (audible as thumps and lost headroom).
  private readonly dcBlock: BiquadFilterNode;
  private readonly ctx: AudioContext;
  private effect: BuiltEffect | null = null;
  private currentId: TeiscoPedalId = 'none';
  private isConnected = false;
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.fxIn = ctx.createGain();
    this.fxOut = ctx.createGain();
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.dcBlock = ctx.createBiquadFilter();
    this.dcBlock.type = 'highpass';
    this.dcBlock.frequency.value = 10;
    this.dcBlock.Q.value = -3; // dB: Butterworth, flat above the corner
    this.dcBlock.connect(this.wetGain);

    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;

    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);
    this.wetGain.connect(this.output);
  }

  public isActive(): boolean {
    return this.isConnected && this.effect !== null;
  }

  public getActiveId(): TeiscoPedalId | null {
    return this.isActive() ? this.currentId : null;
  }

  private setGraphConnected(connect: boolean): void {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (connect) {
      if (!this.isConnected) {
        this.input.connect(this.fxIn);
        this.fxOut.connect(this.dcBlock);
        this.isConnected = true;
      }
      return;
    }
    if (this.isConnected) {
      this.disconnectTimer = setTimeout(() => {
        this.disconnectTimer = null;
        try {
          this.input.disconnect(this.fxIn);
          this.fxOut.disconnect(this.dcBlock);
        } catch {
          // ignore
        }
        this.isConnected = false;
      }, 36);
    }
  }

  public apply(slot: PedalSlotState, commit = true): void {
    const now = this.ctx.currentTime;
    if (slot.id !== this.currentId) {
      this.teardown();
      this.currentId = slot.id;
      if (slot.id !== 'none') {
        this.effect = this.build(slot.id);
      }
    }

    const moreIndependent = slot.id === 'xeisco-distortion' && (slot.knobs.moreOn ?? 0) >= 0.5;
    const active = slot.id !== 'none' && (!slot.bypassed || moreIndependent) && this.effect !== null;
    if (active) {
      this.setGraphConnected(true);
      this.dryGain.gain.setTargetAtTime(0, now, 0.006);
      this.wetGain.gain.setTargetAtTime(1, now, 0.006);
      this.effect?.update(slot, now, commit);
    } else {
      this.dryGain.gain.setTargetAtTime(1, now, 0.006);
      this.wetGain.gain.setTargetAtTime(0, now, 0.006);
      this.setGraphConnected(false);
    }
  }

  private teardown(): void {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (this.isConnected) {
      try {
        this.input.disconnect(this.fxIn);
        this.fxOut.disconnect(this.dcBlock);
      } catch {
        // ignore
      }
      this.isConnected = false;
    }
    if (this.effect) {
      try {
        this.effect.dispose();
      } catch {
        // ignore
      }
      this.effect = null;
    }
  }

  public dispose(): void {
    this.teardown();
    this.input.disconnect();
    this.output.disconnect();
    this.fxIn.disconnect();
    this.fxOut.disconnect();
    this.dryGain.disconnect();
    this.dcBlock.disconnect();
    this.wetGain.disconnect();
  }

  private build(id: Exclude<TeiscoPedalId, 'none'>): BuiltEffect {
    const ctx = this.ctx;
    const inNode = this.fxIn;
    const wetOut = this.fxOut;

    const cleanup = (nodes: AudioNode[], stops: (OscillatorNode | AudioScheduledSourceNode)[] = []) => {
      for (const s of stops) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    };

    switch (id) {
      case 'flanger': {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const delay = ctx.createDelay(0.05);
        const fbDamp = ctx.createBiquadFilter();
        const fb = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        const out = ctx.createGain();

        dry.gain.value = 0.72;
        wet.gain.value = 0.62;
        delay.delayTime.value = 0.004;
        fbDamp.type = 'lowpass';
        fbDamp.frequency.value = 7200;
        lfo.type = 'triangle';
        lfo.start();

        inNode.connect(dry);
        dry.connect(out);
        inNode.connect(delay);
        delay.connect(fbDamp);
        fbDamp.connect(fb);
        fb.connect(delay);
        fbDamp.connect(wet);
        wet.connect(out);
        out.connect(wetOut);
        lfo.connect(lfoDepth);
        lfoDepth.connect(delay.delayTime);

        return {
          id,
          update: (slot, now) => {
            const rate = slot.knobs.rate ?? 0.35;
            const color = slot.knobs.color ?? 0.55;
            const range = slot.knobs.range ?? 0.65;
            const hard = slot.toggle === 'hard';
            lfo.frequency.setTargetAtTime(0.08 + rate * 4.2, now, 0.02);
            const base = 0.002 + range * 0.0038;
            const depthSec = Math.min(base * 0.82, 0.0007 + range * 0.0036);
            delay.delayTime.setTargetAtTime(base, now, 0.02);
            lfoDepth.gain.setTargetAtTime(depthSec, now, 0.02);
            const fbVal = (hard ? 0.72 : 0.44) * (0.12 + color * 0.86);
            fb.gain.setTargetAtTime(hard ? fbVal : -fbVal, now, 0.02);
          },
          dispose: () => {
            inNode.disconnect(dry);
            inNode.disconnect(delay);
            cleanup([dry, wet, delay, fbDamp, fb, lfo, lfoDepth, out], [lfo]);
          },
        };
      }

      case 'analog-chorus': {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const delay = ctx.createDelay(0.08);
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        const tone = ctx.createBiquadFilter();
        const out = ctx.createGain();

        dry.gain.value = 0.82;
        delay.delayTime.value = 0.018;
        tone.type = 'lowpass';
        tone.frequency.value = 4800;
        lfo.type = 'sine';
        lfo.start();

        inNode.connect(dry);
        dry.connect(out);
        inNode.connect(delay);
        delay.connect(tone);
        tone.connect(wet);
        wet.connect(out);
        out.connect(wetOut);
        lfo.connect(lfoDepth);
        lfoDepth.connect(delay.delayTime);

        return {
          id,
          update: (slot, now) => {
            const rate = slot.knobs.rate ?? 0.35;
            const depth = slot.knobs.depth ?? 0.62;
            const level = slot.knobs.level ?? 0.55;
            lfo.frequency.setTargetAtTime(0.18 + rate * 5.2, now, 0.02);
            lfoDepth.gain.setTargetAtTime(0.0008 + depth * 0.0075, now, 0.02);
            wet.gain.setTargetAtTime(level * 0.92, now, 0.02);
          },
          dispose: () => {
            inNode.disconnect(dry);
            inNode.disconnect(delay);
            cleanup([dry, wet, delay, lfo, lfoDepth, tone, out], [lfo]);
          },
        };
      }

      case 'analog-delay': {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const delay = ctx.createDelay(1.0);
        const fb = ctx.createGain();
        const dcBlock = ctx.createBiquadFilter();
        const darkFilter = ctx.createBiquadFilter();
        const sat = ctx.createWaveShaper();
        const out = ctx.createGain();

        dry.gain.value = 1.0;
        delay.delayTime.value = 0.32;
        dcBlock.type = 'highpass';
        dcBlock.frequency.value = 60;
        dcBlock.Q.value = -3; // dB: Butterworth, flat above the corner
        darkFilter.type = 'lowpass';
        darkFilter.frequency.value = 2100;
        darkFilter.Q.value = -3; // dB: Butterworth, no resonant peak in the loop
        const satAmt = 2.2;
        sat.curve = makeSoftClipCurve(satAmt);
        sat.oversample = '2x';
        const maxFb = 0.86 / softClipSmallSignalGain(satAmt);

        inNode.connect(dry);
        dry.connect(out);
        inNode.connect(delay);
        delay.connect(dcBlock);
        dcBlock.connect(darkFilter);
        darkFilter.connect(sat);
        sat.connect(fb);
        fb.connect(delay);
        darkFilter.connect(wet);
        wet.connect(out);
        out.connect(wetOut);

        return {
          id,
          update: (slot, now) => {
            const time = slot.knobs.time ?? 0.45;
            const echo = slot.knobs.echo ?? 0.42;
            const fback = slot.knobs.fback ?? 0.45;
            delay.delayTime.setTargetAtTime(0.045 + time * 0.62, now, 0.035);
            wet.gain.setTargetAtTime(echo * 0.85, now, 0.02);
            // Compensate for the waveshaper's small-signal slope so repeats always decay cleanly.
            fb.gain.setTargetAtTime(Math.max(0, Math.min(1, fback)) * maxFb, now, 0.02);
          },
          dispose: () => {
            inNode.disconnect(dry);
            inNode.disconnect(delay);
            cleanup([dry, wet, delay, fb, dcBlock, darkFilter, sat, out]);
          },
        };
      }

      case 'phaser': {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const fb = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        const out = ctx.createGain();

        dry.gain.value = 0.65;
        wet.gain.value = 0.65;
        fb.gain.value = 0.45;
        lfo.type = 'sine';
        lfo.start();

        const stages: BiquadFilterNode[] = [];
        for (let i = 0; i < 6; i++) {
          const ap = ctx.createBiquadFilter();
          ap.type = 'allpass';
          ap.frequency.value = 900 + i * 240;
          ap.Q.value = 1.1;
          stages.push(ap);
        }

        inNode.connect(dry);
        dry.connect(out);
        inNode.connect(stages[0]);
        for (let i = 0; i < stages.length - 1; i++) {
          stages[i].connect(stages[i + 1]);
          lfoDepth.connect(stages[i].frequency);
        }
        lfoDepth.connect(stages[stages.length - 1].frequency);
        lfo.connect(lfoDepth);
        stages[stages.length - 1].connect(fb);
        fb.connect(stages[0]);
        stages[stages.length - 1].connect(wet);
        wet.connect(out);
        out.connect(wetOut);

        return {
          id,
          update: (slot, now) => {
            const speed = slot.knobs.speed ?? 0.42;
            const modern = slot.toggle === 'modern';
            lfo.frequency.setTargetAtTime(0.12 + speed * 6.5, now, 0.02);
            // Keep LFO swing strictly below lowest allpass center freq so cutoff never goes negative
            lfoDepth.gain.setTargetAtTime(modern ? 620 : 480, now, 0.02);
            fb.gain.setTargetAtTime(modern ? 0.56 : 0.36, now, 0.02);
            for (let i = 0; i < stages.length; i++) {
              const base = modern ? 920 + i * 280 : 780 + i * 220;
              stages[i].frequency.setTargetAtTime(base, now, 0.02);
              stages[i].Q.setTargetAtTime(modern ? 1.9 : 1.0, now, 0.02);
            }
          },
          dispose: () => {
            inNode.disconnect(dry);
            inNode.disconnect(stages[0]);
            cleanup([dry, wet, fb, lfo, lfoDepth, out, ...stages], [lfo]);
          },
        };
      }

      case 'boost': {
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const treble = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastBiasKey = '';

        shaper.oversample = '2x';
        treble.type = 'highshelf';
        treble.frequency.value = 2400;

        inNode.connect(pre);
        pre.connect(shaper);
        shaper.connect(treble);
        treble.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.55;
            const bias = slot.knobs.bias ?? 0.5;
            const tr = slot.knobs.treble ?? 0.58;
            const v = slot.knobs.volume ?? 0.55;
            pre.gain.setTargetAtTime(0.85 + gain * 3.8, now, 0.015);
            const biasKey = `${Math.round(bias * 40)}:${Math.round(gain * 20)}`;
            if (biasKey !== lastBiasKey && (commit || !shaper.curve)) {
              lastBiasKey = biasKey;
              shaper.curve = makeSoftClipCurve(1.4 + gain * 2.8, (bias - 0.5) * 1.4);
            }
            treble.gain.setTargetAtTime((tr - 0.5) * 14, now, 0.015);
            vol.gain.setTargetAtTime(0.25 + v * 1.35, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, shaper, treble, vol]);
          },
        };
      }

      case 'compressor': {
        const comp = ctx.createDynamicsCompressor();
        const tone = ctx.createBiquadFilter();
        const level = ctx.createGain();

        comp.knee.value = 18;
        comp.attack.value = 0.006;
        comp.release.value = 0.14;
        tone.type = 'highshelf';
        tone.frequency.value = 2200;

        inNode.connect(comp);
        comp.connect(tone);
        tone.connect(level);
        level.connect(wetOut);

        return {
          id,
          update: (slot, now) => {
            const sens = slot.knobs.sensitivity ?? 0.6;
            const t = slot.knobs.tone ?? 0.55;
            const lvl = slot.knobs.level ?? 0.6;
            const boost = slot.toggle === 'on';
            comp.threshold.setTargetAtTime(-8 - sens * 34, now, 0.02);
            comp.ratio.setTargetAtTime(2.5 + sens * 9.5, now, 0.02);
            tone.gain.setTargetAtTime((t - 0.5) * 12, now, 0.02);
            const boostMul = boost ? 1.65 : 1.0;
            level.gain.setTargetAtTime((0.45 + lvl * 1.45) * boostMul, now, 0.02);
          },
          dispose: () => {
            inNode.disconnect(comp);
            cleanup([comp, tone, level]);
          },
        };
      }

      case 'metal-dist': {
        const pre = ctx.createGain();
        const hp = ctx.createBiquadFilter();
        const shaper = ctx.createWaveShaper();
        const boostFilter = ctx.createBiquadFilter();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastDistKey = '';

        hp.type = 'highpass';
        hp.frequency.value = 110;
        shaper.oversample = '2x';
        tone.type = 'lowpass';
        tone.Q.value = 0.9;

        inNode.connect(hp);
        hp.connect(pre);
        pre.connect(shaper);
        shaper.connect(boostFilter);
        boostFilter.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const dist = slot.knobs.dist ?? 0.72;
            const t = slot.knobs.tone ?? 0.58;
            const v = slot.knobs.volume ?? 0.52;
            const boost = slot.toggle;
            pre.gain.setTargetAtTime(1.6 + dist * 6.5, now, 0.015);
            const distKey = `${Math.round(dist * 30)}`;
            if (distKey !== lastDistKey && (commit || !shaper.curve)) {
              lastDistKey = distKey;
              shaper.curve = makeMetalClipCurve(dist);
            }
            if (boost === 'high') {
              boostFilter.type = 'highshelf';
              boostFilter.frequency.setTargetAtTime(2600, now, 0.015);
              boostFilter.gain.setTargetAtTime(8, now, 0.015);
            } else if (boost === 'low') {
              boostFilter.type = 'lowshelf';
              boostFilter.frequency.setTargetAtTime(220, now, 0.015);
              boostFilter.gain.setTargetAtTime(8, now, 0.015);
            } else {
              boostFilter.gain.setTargetAtTime(0, now, 0.015);
            }
            tone.frequency.setTargetAtTime(1100 + Math.pow(t, 1.4) * 7800, now, 0.015);
            vol.gain.setTargetAtTime(v * 0.82, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(hp);
            cleanup([hp, pre, shaper, boostFilter, tone, vol]);
          },
        };
      }

      case 'vintage-dist': {
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const mid = ctx.createBiquadFilter();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastGainKey = '';

        shaper.oversample = '2x';
        mid.type = 'peaking';
        mid.frequency.value = 920;
        mid.Q.value = 0.85;
        mid.gain.value = 4.5;
        tone.type = 'lowpass';

        inNode.connect(pre);
        pre.connect(shaper);
        shaper.connect(mid);
        mid.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.62;
            const t = slot.knobs.tone ?? 0.55;
            const lvl = slot.knobs.level ?? 0.55;
            pre.gain.setTargetAtTime(1.2 + gain * 5.2, now, 0.015);
            const gKey = `${Math.round(gain * 30)}`;
            if (gKey !== lastGainKey && (commit || !shaper.curve)) {
              lastGainKey = gKey;
              shaper.curve = makeSoftClipCurve(3.5 + gain * 16, 0.25);
            }
            tone.frequency.setTargetAtTime(850 + Math.pow(t, 1.5) * 7200, now, 0.015);
            vol.gain.setTargetAtTime(lvl * 0.85, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, shaper, mid, tone, vol]);
          },
        };
      }

      case 'dee-od': {
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const voice = ctx.createBiquadFilter();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastGainKey = '';

        shaper.oversample = '2x';
        voice.type = 'peaking';
        voice.Q.value = 1.25;
        voice.gain.value = 5.5;
        tone.type = 'lowpass';

        inNode.connect(pre);
        pre.connect(shaper);
        shaper.connect(voice);
        voice.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.5;
            const t = slot.knobs.tone ?? 0.55;
            const vc = slot.knobs.voice ?? 0.52;
            const v = slot.knobs.volume ?? 0.55;
            pre.gain.setTargetAtTime(1.1 + gain * 3.6, now, 0.015);
            const gKey = `${Math.round(gain * 24)}`;
            if (gKey !== lastGainKey && (commit || !shaper.curve)) {
              lastGainKey = gKey;
              shaper.curve = makeSoftClipCurve(2.2 + gain * 9, 0.14);
            }
            voice.frequency.setTargetAtTime(480 + vc * 1650, now, 0.015);
            tone.frequency.setTargetAtTime(1400 + Math.pow(t, 1.3) * 8400, now, 0.015);
            vol.gain.setTargetAtTime(v * 0.95, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, shaper, voice, tone, vol]);
          },
        };
      }

      case 'blues-od': {
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const glass = ctx.createBiquadFilter();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastGainKey = '';

        shaper.oversample = '2x';
        glass.type = 'highshelf';
        glass.frequency.value = 3200;
        glass.gain.value = 3.2;
        tone.type = 'lowpass';

        inNode.connect(pre);
        pre.connect(shaper);
        shaper.connect(glass);
        glass.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.48;
            const t = slot.knobs.tone ?? 0.55;
            const lvl = slot.knobs.level ?? 0.56;
            pre.gain.setTargetAtTime(1.0 + gain * 3.2, now, 0.015);
            const gKey = `${Math.round(gain * 24)}`;
            if (gKey !== lastGainKey && (commit || !shaper.curve)) {
              lastGainKey = gKey;
              shaper.curve = makeSoftClipCurve(1.8 + gain * 7.2, 0.18);
            }
            tone.frequency.setTargetAtTime(1600 + Math.pow(t, 1.3) * 9000, now, 0.015);
            vol.gain.setTargetAtTime(lvl * 0.98, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, shaper, glass, tone, vol]);
          },
        };
      }

      case 'fuzz': {
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastSusKey = '';

        shaper.oversample = '2x';
        tone.type = 'lowpass';
        tone.Q.value = 0.85;

        inNode.connect(pre);
        pre.connect(shaper);
        shaper.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const sus = slot.knobs.sustain ?? 0.7;
            const t = slot.knobs.tone ?? 0.52;
            const v = slot.knobs.volume ?? 0.5;
            pre.gain.setTargetAtTime(1.4 + sus * 5.8, now, 0.015);
            const sKey = `${Math.round(sus * 30)}`;
            if (sKey !== lastSusKey && (commit || !shaper.curve)) {
              lastSusKey = sKey;
              shaper.curve = makeVelcroFuzzCurve(sus);
            }
            tone.frequency.setTargetAtTime(750 + Math.pow(t, 1.45) * 6800, now, 0.015);
            vol.gain.setTargetAtTime(v * 0.76, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, shaper, tone, vol]);
          },
        };
      }

      case 'el-jefe-ps3': {
        const ps3 = new AudioWorkletNode(ctx, 'boss-ps3-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          channelCount: 2,
          channelCountMode: 'explicit',
        });

        inNode.connect(ps3);
        ps3.connect(wetOut);

        const pushParams = (slot: PedalSlotState) => {
          const modeNum = Number.parseInt(slot.toggle || '7', 10);
          ps3.port.postMessage({
            type: 'params',
            mode: Number.isFinite(modeNum) ? modeNum : 7,
            balance: slot.knobs.balance ?? 0.5,
            feedback: slot.knobs.feedback ?? 0.48,
            delayTime: slot.knobs.delayTime ?? 0.45,
            pitchA: slot.knobs.pitchA ?? 25 / 26,
            pitchB: slot.knobs.pitchB ?? 20 / 26,
            exp: slot.knobs.exp ?? 0,
          });
        };

        return {
          id,
          update: (slot) => {
            pushParams(slot);
          },
          dispose: () => {
            try {
              ps3.port.postMessage({ type: 'dispose' });
            } catch {
              // ignore
            }
            try {
              inNode.disconnect(ps3);
            } catch {
              // ignore
            }
            cleanup([ps3]);
          },
        };
      }

      // ---- 5 Full-Size Xeisco Reissue Pedals ----
      case 'xeisco-boost': {
        const preEq = ctx.createBiquadFilter();
        const topBoost = ctx.createBiquadFilter();
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const vol = ctx.createGain();
        let lastKey = '';

        preEq.type = 'highpass';
        preEq.frequency.value = 30;
        preEq.Q.value = 0.7;
        topBoost.type = 'highshelf';
        topBoost.frequency.value = 2300;
        topBoost.gain.value = 0;
        shaper.oversample = '2x';

        inNode.connect(preEq);
        preEq.connect(topBoost);
        topBoost.connect(pre);
        pre.connect(shaper);
        shaper.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.45;
            const level = slot.knobs.level ?? 0.55;
            const is24v = (slot.knobs.voltage ?? 1) >= 0.5;
            const eq = slot.toggle || 'flat';

            // 3-way EQ toggle: normal (tight low roll-off), treble (Rangemaster top boost), flat (full range)
            if (eq === 'normal') {
              preEq.frequency.setTargetAtTime(110, now, 0.015);
              topBoost.gain.setTargetAtTime(0, now, 0.015);
            } else if (eq === 'treble') {
              preEq.frequency.setTargetAtTime(220, now, 0.015);
              topBoost.gain.setTargetAtTime(8.0, now, 0.015);
            } else {
              preEq.frequency.setTargetAtTime(24, now, 0.015);
              topBoost.gain.setTargetAtTime(0, now, 0.015);
            }

            // 24V offers massive clean headroom; 9V compresses warmer/earlier
            const driveAmt = is24v ? 0.9 + gain * 1.65 : 1.7 + gain * 3.4;
            const key = `${is24v ? 24 : 9}:${Math.round(gain * 24)}`;
            if (key !== lastKey && (commit || !shaper.curve)) {
              lastKey = key;
              shaper.curve = makeSoftClipCurve(driveAmt, is24v ? 0.06 : 0.22);
            }
            pre.gain.setTargetAtTime(is24v ? 0.95 + gain * 2.2 : 1.05 + gain * 3.2, now, 0.015);
            vol.gain.setTargetAtTime(0.35 + level * (is24v ? 1.55 : 1.25), now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(preEq);
            cleanup([preEq, topBoost, pre, shaper, vol]);
          },
        };
      }

      case 'xeisco-delay': {
        // BBD-inspired analog delay (40–600 ms) with modulated repeats and Slow/Fast LFO switch
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        const delay = ctx.createDelay(0.9);
        const dcBlock = ctx.createBiquadFilter();
        const bbdLp = ctx.createBiquadFilter();
        const bbdLp2 = ctx.createBiquadFilter();
        const bbdBody = ctx.createBiquadFilter();
        const sat = ctx.createWaveShaper();
        const fb = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        const out = ctx.createGain();

        dry.gain.value = 1.0;
        delay.delayTime.value = 0.32;
        dcBlock.type = 'highpass';
        dcBlock.frequency.value = 60;
        dcBlock.Q.value = -3; // dB: Butterworth, flat above the corner
        bbdLp.type = 'lowpass';
        bbdLp.frequency.value = 2100;
        bbdLp.Q.value = -3; // dB: Butterworth, no resonant peak in the loop
        bbdLp2.type = 'lowpass';
        bbdLp2.frequency.value = 2850;
        bbdLp2.Q.value = -3;
        bbdBody.type = 'peaking';
        bbdBody.frequency.value = 420;
        bbdBody.Q.value = 0.9;
        bbdBody.gain.value = 2.0;
        const satAmt = 2.1;
        sat.curve = makeSoftClipCurve(satAmt);
        sat.oversample = '2x';
        // Account for both the waveshaper slope and +2 dB peaking EQ so loop gain stays strictly < 1.0.
        const loopPreampGain = softClipSmallSignalGain(satAmt) * Math.pow(10, bbdBody.gain.value / 20);
        const maxFb = 0.9 / loopPreampGain;
        lfo.type = 'sine';
        lfo.start();

        inNode.connect(dry);
        dry.connect(out);
        inNode.connect(delay);
        delay.connect(dcBlock);
        dcBlock.connect(bbdLp);
        bbdLp.connect(bbdLp2);
        bbdLp2.connect(bbdBody);
        bbdBody.connect(sat);
        sat.connect(fb);
        fb.connect(delay);
        bbdBody.connect(wet);
        wet.connect(out);
        out.connect(wetOut);
        lfo.connect(lfoDepth);
        lfoDepth.connect(delay.delayTime);

        return {
          id,
          update: (slot, now) => {
            const level = slot.knobs.level ?? 0.5;
            const feedback = slot.knobs.feedback ?? 0.48;
            const time = slot.knobs.time ?? 0.5;
            const depth = slot.knobs.depth ?? 0.35;
            const rate = slot.knobs.rate ?? 0.4;
            const fast = slot.toggle === 'fast';

            const delaySec = 0.04 + time * 0.56; // 40ms to 600ms
            delay.delayTime.setTargetAtTime(delaySec, now, 0.038);
            wet.gain.setTargetAtTime(level * 0.88, now, 0.02);
            fb.gain.setTargetAtTime(Math.max(0, Math.min(1, feedback)) * maxFb, now, 0.02);
            const lfoHz = fast ? 1.2 + rate * 7.2 : 0.18 + rate * 2.1;
            const maxDepth = Math.min(delaySec * 0.45, 0.012);
            lfo.frequency.setTargetAtTime(lfoHz, now, 0.02);
            lfoDepth.gain.setTargetAtTime(depth * maxDepth, now, 0.02);
          },
          dispose: () => {
            inNode.disconnect(dry);
            inNode.disconnect(delay);
            cleanup([dry, wet, delay, dcBlock, bbdLp, bbdLp2, bbdBody, sat, fb, lfo, lfoDepth, out], [lfo]);
          },
        };
      }

      case 'xeisco-fuzz': {
        // Foxx Tone Machine-inspired silicon fuzz with switchable upper-octave rectifier
        const pre = ctx.createGain();
        const fuzzShaper = ctx.createWaveShaper();
        const octBranch = ctx.createWaveShaper();
        const octFilter = ctx.createBiquadFilter();
        const octGain = ctx.createGain();
        const mainGain = ctx.createGain();
        const tone = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastGainKey = '';

        fuzzShaper.oversample = '2x';
        octBranch.curve = makeOctaveRectifierCurve();
        octBranch.oversample = '2x';
        octFilter.type = 'bandpass';
        octFilter.frequency.value = 1150;
        octFilter.Q.value = 0.72;
        mainGain.gain.value = 0.88;
        octGain.gain.value = 0;
        tone.type = 'lowpass';
        tone.Q.value = 0.8;

        inNode.connect(pre);
        pre.connect(fuzzShaper);
        fuzzShaper.connect(mainGain);
        mainGain.connect(tone);
        // Parallel upper-octave full-wave rectifier branch
        pre.connect(octBranch);
        octBranch.connect(octFilter);
        octFilter.connect(octGain);
        octGain.connect(tone);
        tone.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.65;
            const t = slot.knobs.tone ?? 0.55;
            const level = slot.knobs.level ?? 0.48;
            const octOn = slot.toggle === 'on';

            pre.gain.setTargetAtTime(1.5 + gain * 5.6, now, 0.015);
            const gKey = `${Math.round(gain * 30)}`;
            if (gKey !== lastGainKey && (commit || !fuzzShaper.curve)) {
              lastGainKey = gKey;
              fuzzShaper.curve = makeVelcroFuzzCurve(0.25 + gain * 0.72);
            }
            mainGain.gain.setTargetAtTime(octOn ? 0.64 : 0.9, now, 0.015);
            octGain.gain.setTargetAtTime(octOn ? 0.72 : 0, now, 0.015);
            tone.frequency.setTargetAtTime(780 + Math.pow(t, 1.4) * 7600, now, 0.015);
            vol.gain.setTargetAtTime(level * 0.78, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(pre);
            cleanup([pre, fuzzShaper, octBranch, octFilter, octGain, mainGain, tone, vol]);
          },
        };
      }

      case 'xeisco-overdrive': {
        // Transparent low-to-medium gain soft clipper with active Bass/Treble EQ and Kick switch
        const kickMid = ctx.createBiquadFilter();
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const bass = ctx.createBiquadFilter();
        const treble = ctx.createBiquadFilter();
        const vol = ctx.createGain();
        let lastKey = '';

        kickMid.type = 'peaking';
        kickMid.frequency.value = 780;
        kickMid.Q.value = 1.1;
        kickMid.gain.value = 0;
        shaper.oversample = '2x';
        bass.type = 'lowshelf';
        bass.frequency.value = 240;
        treble.type = 'highshelf';
        treble.frequency.value = 2800;

        inNode.connect(kickMid);
        kickMid.connect(pre);
        pre.connect(shaper);
        shaper.connect(bass);
        bass.connect(treble);
        treble.connect(vol);
        vol.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const gain = slot.knobs.gain ?? 0.48;
            const b = slot.knobs.bass ?? 0.5;
            const tr = slot.knobs.treble ?? 0.55;
            const level = slot.knobs.level ?? 0.55;
            const kickOn = slot.toggle === 'on';

            kickMid.gain.setTargetAtTime(kickOn ? 5.5 : 0, now, 0.015);
            pre.gain.setTargetAtTime((kickOn ? 1.55 : 0.95) + gain * (kickOn ? 4.2 : 2.9), now, 0.015);
            const kKey = `${kickOn ? 1 : 0}:${Math.round(gain * 24)}`;
            if (kKey !== lastKey && (commit || !shaper.curve)) {
              lastKey = kKey;
              shaper.curve = makeSoftClipCurve((kickOn ? 2.8 : 1.5) + gain * 7.5, kickOn ? 0.2 : 0.08);
            }
            bass.gain.setTargetAtTime((b - 0.5) * 18, now, 0.015);
            treble.gain.setTargetAtTime((tr - 0.5) * 18, now, 0.015);
            vol.gain.setTargetAtTime((0.2 + level * 1.1) * (kickOn ? 0.86 : 1.0), now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(kickMid);
            cleanup([kickMid, pre, shaper, bass, treble, vol]);
          },
        };
      }

      case 'xeisco-distortion': {
        // True dual-channel British Plexi distortion (Muscle & Tight toggles) + independent MORE boost
        const distDry = ctx.createGain();
        const distWet = ctx.createGain();
        const preMore = ctx.createGain();
        const tightHp = ctx.createBiquadFilter();
        const pre = ctx.createGain();
        const shaper = ctx.createWaveShaper();
        const tone = ctx.createBiquadFilter();
        const presence = ctx.createBiquadFilter();
        const levelGain = ctx.createGain();
        const moreGain = ctx.createGain();
        const moreClip = ctx.createWaveShaper();
        let lastKey = '';

        distDry.gain.value = 0;
        distWet.gain.value = 1;
        tightHp.type = 'highpass';
        tightHp.frequency.value = 35;
        tightHp.Q.value = 0.75;
        shaper.oversample = '2x';
        tone.type = 'lowpass';
        tone.Q.value = 0.85;
        presence.type = 'highshelf';
        presence.frequency.value = 4500;
        moreClip.curve = makeSoftClipCurve(1.4, 0.04);
        moreClip.oversample = '2x';

        // Distortion branch
        inNode.connect(tightHp);
        tightHp.connect(pre);
        pre.connect(shaper);
        shaper.connect(tone);
        tone.connect(presence);
        presence.connect(levelGain);
        levelGain.connect(distWet);
        distWet.connect(preMore);

        // Clean bypass branch (lets MORE boost run independently when DIST is bypassed!)
        inNode.connect(distDry);
        distDry.connect(preMore);

        preMore.connect(moreGain);
        moreGain.connect(moreClip);
        moreClip.connect(wetOut);

        return {
          id,
          update: (slot, now, commit) => {
            const distOn = !slot.bypassed;
            const gain = slot.knobs.gain ?? 0.68;
            const t = slot.knobs.tone ?? 0.55;
            const pres = slot.knobs.presence ?? 0.52;
            const lvl = slot.knobs.level ?? 0.5;
            const more = slot.knobs.more ?? 0.55;
            const muscleOn = slot.toggle === 'on';
            const tightOn = (slot.knobs.tight ?? 0) >= 0.5;
            const moreOn = (slot.knobs.moreOn ?? 0) >= 0.5;

            distWet.gain.setTargetAtTime(distOn ? 1 : 0, now, 0.008);
            distDry.gain.setTargetAtTime(distOn ? 0 : 1, now, 0.008);

            tightHp.frequency.setTargetAtTime(tightOn ? 145 : 35, now, 0.015);
            pre.gain.setTargetAtTime((muscleOn ? 2.1 : 1.35) + gain * (muscleOn ? 5.6 : 4.2), now, 0.015);
            const key = `${muscleOn ? 1 : 0}:${Math.round(gain * 28)}`;
            if (key !== lastKey && (commit || !shaper.curve)) {
              lastKey = key;
              shaper.curve = makePlexiCurve(gain, muscleOn);
            }
            tone.frequency.setTargetAtTime(950 + Math.pow(t, 1.35) * 6900, now, 0.015);
            presence.gain.setTargetAtTime((pres - 0.5) * 14, now, 0.015);
            levelGain.gain.setTargetAtTime(lvl * 0.85, now, 0.015);
            moreGain.gain.setTargetAtTime(moreOn ? 1.0 + more * 1.45 : 1.0, now, 0.015);
          },
          dispose: () => {
            inNode.disconnect(tightHp);
            inNode.disconnect(distDry);
            cleanup([distDry, distWet, preMore, tightHp, pre, shaper, tone, presence, levelGain, moreGain, moreClip]);
          },
        };
      }
    }
  }
}

export class TeiscoPedalboardDsp {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private readonly slots: PedalSlotDsp[];

  constructor(ctx: AudioContext, slotCount = 5) {
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.slots = Array.from({ length: slotCount }, () => new PedalSlotDsp(ctx));

    let prev: AudioNode = this.input;
    for (const s of this.slots) {
      prev.connect(s.input);
      prev = s.output;
    }
    prev.connect(this.output);
  }

  public applySlots(states: PedalSlotState[], commit = true): void {
    for (let i = 0; i < this.slots.length; i++) {
      const st = states[i] ?? { id: 'none', bypassed: true, knobs: {}, toggle: '' };
      this.slots[i].apply(st, commit);
    }
  }

  public getStats(): { activeCount: number; activeNames: string[]; curveCacheHits: number; curveCacheMisses: number } {
    let activeCount = 0;
    const activeNames: string[] = [];
    for (let i = 0; i < this.slots.length; i++) {
      const id = this.slots[i].getActiveId();
      if (id) {
        activeCount++;
        activeNames.push(`S${i + 1}:${id}`);
      }
    }
    return { activeCount, activeNames, curveCacheHits, curveCacheMisses };
  }

  public dispose(): void {
    for (const s of this.slots) s.dispose();
    this.input.disconnect();
    this.output.disconnect();
  }
}
