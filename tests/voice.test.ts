// Offline checks of the voice model: `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KawaiVoice, vcoWaveSample } from '../src/audio/kawaiVoice';
import { DEFAULT_SYNTH_PARAMS, FACTORY_PRESETS, type KawaiSynthParams } from '../src/audio/kawaiParams';

const SR = 48000;
const base: KawaiSynthParams = {
  ...DEFAULT_SYNTH_PARAMS, mainsMode: 'clean', vcfEnvI: 0, cutoffHz: 20000, peak: 0, hpfHz: 10,
  vcaModSource: 'KYBD', portamentoTime: 0,
};

function render(v: KawaiVoice, seconds: number, ext?: Float32Array): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < out.length; i += 128) {
    v.process(out.subarray(i, i + 128), ext?.subarray(i, i + 128));
  }
  return out;
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
const peakAbs = (x: Float32Array) => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0);

/** Frequency from upward zero crossings. */
function freqOf(x: Float32Array): number {
  let first = -1, last = 0, n = 0;
  for (let i = 1; i < x.length; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) {
      const t = i - 1 + -x[i - 1] / (x[i] - x[i - 1]);
      if (first < 0) first = t;
      else n++;
      last = t;
    }
  }
  return n ? (n * SR) / (last - first) : 0;
}
const held = (p: Partial<KawaiSynthParams>, midi = 69) => {
  const v = new KawaiVoice(SR, { ...base, ...p });
  v.noteOn(midi, 'a');
  return v;
};

test('VCO plays in tune in every footage', () => {
  for (const [footage, hz] of [['16', 220], ['8', 440], ['4', 880]] as const) {
    const f = freqOf(render(held({ footage, vcoWave: 'square' }), 1).subarray(SR / 2));
    assert.ok(Math.abs(f / hz - 1) < 0.003, `${footage}: ${f}`);
  }
});

test('self-oscillation follows the cutoff', () => {
  for (const hz of [100, 440, 1000, 4000, 10000]) {
    const v = new KawaiVoice(SR, { ...base, peak: 1, cutoffHz: hz, vcaInitialGain: 1, source: 'AUDIO_IN' });
    const out = render(v, 2, new Float32Array(2 * SR)).subarray(SR);
    const f = freqOf(out);
    assert.ok(rms(out) > 0.05, `level at ${hz}: ${rms(out)}`);
    assert.ok(Math.abs(1200 * Math.log2(f / hz)) < 35, `tuning at ${hz}: ${f}`);
  }
});

test('no self-oscillation at minimum PEAK', () => {
  const v = new KawaiVoice(SR, { ...base, cutoffHz: 1000, vcaInitialGain: 1, source: 'AUDIO_IN' });
  assert.ok(rms(render(v, 1, new Float32Array(SR)).subarray(SR / 2)) < 0.002);
});

test('VCA closes: no stuck notes', () => {
  for (const env2Mode of ['ad', 'adr', 'ar'] as const) {
    const v = held({ vcaModSource: 'ENV2', env2Mode, env2Decay: 0.3 });
    render(v, 0.3);
    v.noteOff('a');
    assert.ok(peakAbs(render(v, 1.5).subarray(SR)) < 1e-4, env2Mode);
  }
});

test('envelope modes behave as in the manual', () => {
  const level = (mode: 'ad' | 'adr' | 'ar') => {
    const v = held({ vcaModSource: 'ENV2', env2Mode: mode, env2Attack: 0.005, env2Decay: 0.9 });
    const whileHeld = rms(render(v, 2).subarray(SR * 1.8));
    const w = held({ vcaModSource: 'ENV2', env2Mode: mode, env2Attack: 0.005, env2Decay: 0.9 });
    render(w, 0.1);
    w.noteOff('a');
    const afterRelease = rms(render(w, 0.15).subarray(SR * 0.05));
    return { whileHeld, afterRelease };
  };
  const ad = level('ad'), adr = level('adr'), ar = level('ar');
  assert.ok(ar.whileHeld > 0.2 && ad.whileHeld < 0.02 && adr.whileHeld < 0.02, 'sustain only in AR');
  assert.ok(ad.afterRelease < 0.01, 'AD cuts on release');
  assert.ok(adr.afterRelease > 0.1 && ar.afterRelease > 0.1, 'ADR and AR ring on');
});

test('portamento B does not retrigger legato notes, C does', () => {
  const levelAfterLegato = (portamentoMode: 'B' | 'C') => {
    const v = held({ portamentoMode, vcaModSource: 'ENV2', env2Mode: 'adr', env2Decay: 0.6 }, 60);
    render(v, 0.8);
    v.noteOn(64, 'b');
    return rms(render(v, 0.1));
  };
  assert.ok(levelAfterLegato('C') > 4 * levelAfterLegato('B'));
});

test('LFO trigger repeats the envelope at the LFO rate, only while a key is held', () => {
  const v = new KawaiVoice(SR, { ...base, envTrigger: 'LFO', lfoRateHz: 8, vcaModSource: 'ENV2', env2Mode: 'ad', env2Attack: 0.005, env2Decay: 0.06 });
  assert.ok(peakAbs(render(v, 0.5)) < 1e-4);
  v.noteOn(69, 'a');
  const out = render(v, 2);
  const block = SR / 200;
  let bursts = 0, on = false;
  for (let i = 0; i + block <= out.length; i += block) {
    const r = rms(out.subarray(i, i + block));
    if (!on && r > 0.1) { on = true; bursts++; }
    else if (on && r < 0.03) on = false;
  }
  assert.ok(bursts >= 15 && bursts <= 17, `bursts ${bursts}`);
});

test('LOW footage sweeps down to sub-audio', () => {
  const v = held({ footage: 'LOW', tuneSemitones: 0, vcoWave: 'square' }, 60);
  // Count the square wave's rising edges (hysteresis skips the noise between them).
  let edges = 0, armed = true;
  for (const x of render(v, 4)) {
    if (armed && x > 0.1) { edges++; armed = false; }
    else if (x < -0.1) armed = true;
  }
  assert.ok(edges >= 20 && edges <= 23, `edges ${edges}`); // 5.5 Hz for 4 s
});

test('band-limited sawtooth has low aliasing', () => {
  // 3.5 kHz saw: energy at a frequency only reachable by folding must be far below the fundamental.
  const out = render(held({ footage: '2', vcoWave: 'saw' }, 93), 1).subarray(SR / 2);
  const f0 = 440 * Math.pow(2, (93 - 69) / 12) * 4;
  const mag = (hz: number) => {
    let re = 0, im = 0;
    for (let i = 0; i < out.length; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / out.length);
      re += w * out[i] * Math.cos((2 * Math.PI * hz * i) / SR);
      im += w * out[i] * Math.sin((2 * Math.PI * hz * i) / SR);
    }
    return Math.hypot(re, im);
  };
  const alias = SR - 7 * f0 > 0 ? SR - 7 * f0 : 7 * f0 - SR;
  assert.ok(20 * Math.log10(mag(Math.abs(alias)) / mag(f0)) < -45);
  assert.equal(typeof vcoWaveSample(false, 0.5, 0.01), 'number');
});

test('every preset and extreme setting stays finite and below clipping', () => {
  const extremes: Partial<KawaiSynthParams>[] = [
    { peak: 1, vcfEnvI: 1, vcfLfo: 1, vcfExp: 1, vcfModSource: 'SQ', lfoRateHz: 50, footage: '2', vcaInitialGain: 1, mainsMode: '220v50', mainsAmount: 1 },
    { peak: 1, cutoffHz: 16, source: 'NOISE', hpfHz: 16000, vcoLfo: 1, vcoEnv: 1 },
  ];
  for (const p of [...FACTORY_PRESETS.map((x) => x.params), ...extremes]) {
    const v = new KawaiVoice(SR, { ...DEFAULT_SYNTH_PARAMS, ...p });
    v.noteOn(48, 'a');
    const out = render(v, 0.7);
    assert.ok(out.every(Number.isFinite));
    assert.ok(peakAbs(out) < 1.6, `${peakAbs(out)}`);
  }
});
