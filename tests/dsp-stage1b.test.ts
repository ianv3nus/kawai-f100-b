// Verification tests for Stage 1B optimizations:
// 1. SPLIT_EP mono IR null/cancellation against stereo IR ch0 (exact audible channel).
// 2. KawaiVoice silent fast-path: sleep engagement, zero clicks, full release tail,
//    instant wake with preserved first-note attack, and non-sleep guards (hum, drone, AUDIO_IN).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SYNTH_PARAMS, type KawaiSynthParams } from '../src/audio/kawaiParams';
import { KawaiVoice } from '../src/audio/kawaiVoice';
import { generateImpulseSamples } from '../src/audio/rv4ImpulseGen';

const SR = 48000;

function render(v: KawaiVoice, seconds: number, ext?: Float32Array): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  for (let i = 0; i < out.length; i += 128) {
    v.process(out.subarray(i, i + 128), ext?.subarray(i, i + 128));
  }
  return out;
}

function maxAbs(x: Float32Array): number {
  let m = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > m) m = a;
  }
  return m;
}

function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

function maxDelta(x: Float32Array, from = 1, to = x.length): number {
  let m = 0;
  for (let i = Math.max(1, from); i < to; i++) {
    const d = Math.abs(x[i] - x[i - 1]);
    if (d > m) m = d;
  }
  return m;
}

function convolve(sig: Float32Array, ir: Float32Array, outLen: number): Float32Array {
  const y = new Float32Array(outLen);
  const irLen = ir.length;
  for (let i = 0; i < sig.length; i++) {
    const s = sig[i];
    if (s === 0) continue;
    const lim = Math.min(irLen, outLen - i);
    for (let j = 0; j < lim; j++) y[i + j] += s * ir[j];
  }
  return y;
}

test('SPLIT_EP mono IR is bit-identical to stereo IR channel 0 across settings', () => {
  for (const lightMode of [false, true]) {
    for (const time of [0, 0.5, 1]) {
      for (const hiDamp of [0, 0.4, 0.9]) {
        const stereo = generateImpulseSamples(SR, 'plate', time, hiDamp, lightMode, false);
        const mono = generateImpulseSamples(SR, 'plate', time, hiDamp, lightMode, true);
        assert.equal(stereo.channels, 2);
        assert.equal(mono.channels, 1);
        assert.equal(mono.length, stereo.length);

        const ch0 = stereo.data[0];
        const m0 = mono.data[0];
        let diff = 0;
        for (let i = 0; i < mono.length; i++) {
          const d = Math.abs(m0[i] - ch0[i]);
          if (d > diff) diff = d;
        }
        assert.equal(
          diff,
          0,
          `Mismatch for lightMode=${lightMode} time=${time} hiDamp=${hiDamp}: maxDiff=${diff}`
        );
      }
    }
  }
});

test('SPLIT_EP mono convolution cancels completely (-inf dB) against stereo ch0 output', () => {
  // Per W3C Web Audio spec, mono input into a stereo ConvolverNode outputs
  // ch0 = conv(in, ir[0]) and ch1 = conv(in, ir[1]). SPLIT_EP connects only
  // convR output ch0 -> mergeOut ch1, so only ir[0] is ever heard.
  const stereo = generateImpulseSamples(SR, 'plate', 0.0, 0.35, false, false);
  const mono = generateImpulseSamples(SR, 'plate', 0.0, 0.35, false, true);

  // Test signal: impulse + short sawtooth burst (512 samples)
  const sig = new Float32Array(512);
  sig[0] = 1.0;
  for (let i = 100; i < 356; i++) {
    sig[i] = ((i - 100) / 128 - 1) * 0.6;
  }

  const outLen = Math.min(4096, mono.length);
  const yStereoCh0 = convolve(sig, stereo.data[0], outLen);
  const yMono = convolve(sig, mono.data[0], outLen);

  let maxNull = 0;
  for (let i = 0; i < outLen; i++) {
    const d = Math.abs(yMono[i] - yStereoCh0[i]);
    if (d > maxNull) maxNull = d;
  }
  assert.equal(maxNull, 0, `Null test residual: ${maxNull}`);
});

test('KawaiVoice enters exact-zero sleep in silence with zero click at boundary', () => {
  const params: KawaiSynthParams = {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    vcaInitialGain: 0,
  };
  const v = new KawaiVoice(SR, params);
  const out = render(v, 0.5);

  // After ~21 ms (8 blocks of 128), voice sleeps and outputs exact 0.
  const tail = out.subarray(2048);
  assert.equal(maxAbs(tail), 0, 'Expected exact silence once asleep');
  assert.ok(maxDelta(out) < 1e-6, `Unexpected click during idle sleep: ${maxDelta(out)}`);
});

test('KawaiVoice preserves full release tail down below -115 dB before sleeping', () => {
  const params: KawaiSynthParams = {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    vcaInitialGain: 0,
    vcaModSource: 'ENV2',
    env2Mode: 'adr',
    env2Attack: 0.004,
    env2Decay: 0.35,
  };
  const v = new KawaiVoice(SR, params);
  v.noteOn(64, 'n1');
  render(v, 0.12);
  v.noteOff('n1');
  const tail = render(v, 2.0);

  // Find the first index after which all remaining samples are strictly 0.
  let lastNonZero = -1;
  for (let i = tail.length - 1; i >= 0; i--) {
    if (tail[i] !== 0) {
      lastNonZero = i;
      break;
    }
  }
  assert.ok(lastNonZero > SR * 0.5, `Release tail ended too early at sample ${lastNonZero}`);
  // At the transition into exact zero, step size must be < -120 dB (1e-6).
  const edgeStep = lastNonZero + 1 < tail.length ? Math.abs(tail[lastNonZero + 1] - tail[lastNonZero]) : 0;
  assert.ok(edgeStep < 1e-6, `Click at sleep transition: ${edgeStep}`);
  // Tail must settle to exact zero well before 2.0 s.
  assert.equal(maxAbs(tail.subarray(tail.length - 4096)), 0);
});

test('KawaiVoice wakes cleanly from sleep with preserved first-note attack', () => {
  const params: KawaiSynthParams = {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    vcaInitialGain: 0,
    vcaModSource: 'ENV2',
    env2Mode: 'ar',
    env2Attack: 0.002,
    env2Decay: 0.2,
    peak: 0.25,
  };

  const fresh = new KawaiVoice(SR, params);
  const sleeper = new KawaiVoice(SR, params);
  const idleOut = render(sleeper, 1.5);
  assert.equal(maxAbs(idleOut.subarray(idleOut.length - 1024)), 0);

  fresh.noteOn(60, 'a');
  sleeper.noteOn(60, 'a');

  const yFresh = render(fresh, 0.08);
  const yWake = render(sleeper, 0.08);

  // First sample out of sleep must be completely click-free (< -120 dB).
  assert.ok(Math.abs(yWake[0]) < 1e-6, `Wake first sample pop: ${yWake[0]}`);
  // Free-running VCO phase differs from t=0 fresh voice, so RMS/peak match tightly within phase variance.
  const rmsDiffDb = Math.abs(20 * Math.log10((rms(yWake) + 1e-12) / (rms(yFresh) + 1e-12)));
  const peakDiffDb = Math.abs(20 * Math.log10((maxAbs(yWake) + 1e-12) / (maxAbs(yFresh) + 1e-12)));
  assert.ok(rmsDiffDb < 0.25, `Attack RMS diff ${rmsDiffDb.toFixed(4)} dB`);
  assert.ok(peakDiffDb < 0.25, `Attack peak diff ${peakDiffDb.toFixed(4)} dB`);
  // First 10 samples out of sleep must ramp smoothly from exact silence (< -120 dB).
  assert.ok(yWake.every(Number.isFinite));
  assert.ok(maxAbs(yWake.subarray(0, 10)) < 1e-6, `Wake onset pop: ${maxAbs(yWake.subarray(0, 10))}`);
  // Across full sawtooth cycles, max step must match a fresh voice (no sleep/wake spike).
  const wakeDelta = maxDelta(yWake, 0, 512);
  const freshDelta = maxDelta(yFresh, 0, 512);
  assert.ok(wakeDelta <= freshDelta * 1.25 + 1e-4, `Wake step ${wakeDelta} vs fresh ${freshDelta}`);
});

test('KawaiVoice high-PEAK wake has zero pop and responds immediately', () => {
  const params: KawaiSynthParams = {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    vcaInitialGain: 0,
    peak: 0.95,
    cutoffHz: 1200,
    vcaModSource: 'KYBD',
  };
  const sleeper = new KawaiVoice(SR, params);
  render(sleeper, 1.0);
  sleeper.noteOn(57, 'a');
  const y = render(sleeper, 0.1);
  assert.ok(Math.abs(y[0]) < 1e-6, `High-PEAK wake pop: ${y[0]}`);
  assert.ok(rms(y) > 0.05, `Expected audible note after wake, rms=${rms(y)}`);
  assert.ok(y.every(Number.isFinite));
});

test('KawaiVoice does not sleep when drone, mains hum, or AUDIO_IN is active', () => {
  // Drone (vcaInitialGain > 0)
  const drone = new KawaiVoice(SR, { ...DEFAULT_SYNTH_PARAMS, mainsMode: 'clean', vcaInitialGain: 0.5 });
  assert.ok(rms(render(drone, 0.5).subarray(SR / 4)) > 0.02);

  // Mains hum
  const hum = new KawaiVoice(SR, {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: '220v50',
    mainsAmount: 0.8,
    vcaInitialGain: 0,
  });
  assert.ok(maxAbs(render(hum, 0.5).subarray(SR / 4)) > 1e-4);

  // External AUDIO_IN
  const extIn = new Float32Array(SR / 2);
  for (let i = 0; i < extIn.length; i++) extIn[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / SR);
  const extVoice = new KawaiVoice(SR, {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    source: 'AUDIO_IN',
    vcaInitialGain: 0,
  });
  // AUDIO_IN with VCA closed stays silent, verify opening VCA passes audio immediately
  render(extVoice, 0.2, extIn.subarray(0, Math.round(0.2 * SR)));
  extVoice.setParams({
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    source: 'AUDIO_IN',
    vcaInitialGain: 1,
    cutoffHz: 18000,
    peak: 0,
  });
  assert.ok(rms(render(extVoice, 0.2, extIn.subarray(0, Math.round(0.2 * SR))).subarray(2048)) > 0.05);
});
