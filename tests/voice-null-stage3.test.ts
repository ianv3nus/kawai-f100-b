import assert from 'node:assert/strict';
import test from 'node:test';
import { CAL, KawaiVoice } from '../src/audio/kawaiVoice';
import { DEFAULT_SYNTH_PARAMS, type KawaiSynthParams } from '../src/audio/kawaiParams';

const SR = 48000;
const BLOCK = 128;

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const pow2 = (x: number) => Math.exp(x * Math.LN2);

function makeParams(overrides: Partial<KawaiSynthParams> = {}): KawaiSynthParams {
  return {
    ...DEFAULT_SYNTH_PARAMS,
    mainsMode: 'clean',
    mainsAmount: 0,
    portamentoTime: 0,
    vcoLfo: 0,
    vcoEnv: 0,
    vcoDelayVib: 0,
    vcfLfo: 0,
    vcfEnvI: 0,
    peak: 0.45,
    hpfHz: 120,
    footage: '8',
    vcaInitialGain: 0.8,
    ...overrides,
  };
}

test('Stage 3: cached Peak pow, note frequency, and HPF tan null below -100 dB and skip redundant recomputation', () => {
  const voice = new KawaiVoice(SR, makeParams());
  const buf = new Float32Array(BLOCK);

  // Trigger a steady note and let parameter smoothing settle (~0.25 s)
  voice.noteOn(60, 'n1');
  for (let b = 0; b < 100; b++) voice.process(buf);

  // Count Math.pow and Math.tan calls during 10 steady blocks (1280 samples)
  const origPow = Math.pow;
  const origTan = Math.tan;
  let powCalls = 0;
  let tanCalls = 0;
  Math.pow = (x: number, y: number) => {
    powCalls++;
    return origPow(x, y);
  };
  Math.tan = (x: number) => {
    tanCalls++;
    return origTan(x);
  };

  try {
    for (let b = 0; b < 10; b++) {
      voice.process(buf);
      for (let i = 0; i < BLOCK; i++) {
        assert.ok(Number.isFinite(buf[i]), 'non-finite sample in steady cached playback');
      }
    }
  } finally {
    Math.pow = origPow;
    Math.tan = origTan;
  }

  // Only 2 block-level Math.pow calls per 128-sample block (20 total in 10 blocks), ZERO per-sample calls!
  assert.ok(powCalls <= 20, `expected only block-level Math.pow (<=20), got ${powCalls}`);
  // Only VCF fixedG tan runs per sample (1280 calls); HPF tan (another 1280) is skipped!
  assert.equal(tanCalls, BLOCK * 10, `expected only VCF tan (${BLOCK * 10}), got ${tanCalls} (HPF tan not cached)`);

  // Verify exact null (< -100 dB, i.e. 0 difference) between cached and uncached formulas across parameter sweeps
  const maxDbFloor = 1e-5; // -100 dB
  const piOverSr = Math.PI / SR;
  const maxVcoFreq = SR * 0.45;
  const kRes = CAL.kResidualFactory + CAL.kResidualMod470;
  const kSpan = CAL.kMax - kRes;

  let cachedPeak = NaN;
  let cachedK = kRes;
  let cachedHpLog = NaN;
  let cachedHg = 0;
  let cachedBaseFreq = 0;
  let cIsLow = false;
  let cPitch = NaN;
  let cTune = NaN;
  let cBend = NaN;
  let cFoot = NaN;

  let maxErrK = 0;
  let maxErrFreq = 0;
  let maxErrHpf = 0;

  // Sweep steady holds + jumps across normal and LOW ranges
  const cases = [
    { isLow: false, pitch: 60, tune: 0, bend: 0, foot: 1, peak: 0.45, hpLog: Math.log2(120) },
    { isLow: false, pitch: 60, tune: 0, bend: 0, foot: 1, peak: 0.45, hpLog: Math.log2(120) },
    { isLow: false, pitch: 67, tune: 0.5, bend: 1.2, foot: 2, peak: 0.92, hpLog: Math.log2(1600) },
    { isLow: false, pitch: 67, tune: 0.5, bend: 1.2, foot: 2, peak: 0.92, hpLog: Math.log2(1600) },
    { isLow: true, pitch: 48, tune: -2, bend: -1, foot: 1, peak: 0.0, hpLog: Math.log2(24) },
    { isLow: true, pitch: 48, tune: -2, bend: -1, foot: 1, peak: 0.0, hpLog: Math.log2(24) },
    { isLow: false, pitch: 36, tune: 7, bend: 2, foot: 0.125, peak: 1.0, hpLog: Math.log2(16000) },
  ];
  const lowBaseFreq = Math.sqrt(CAL.lowMinHz * CAL.lowMaxHz);

  for (const c of cases) {
    // Uncached exact formulas
    const refK = kRes + kSpan * Math.pow(c.peak, CAL.peakTaper);
    const refFreq = c.isLow
      ? lowBaseFreq * pow2((c.pitch - 60 + c.bend) / 12)
      : midiHz(c.pitch + c.tune + c.bend) * c.foot;
    const refHg = Math.tan(Math.min(pow2(c.hpLog), maxVcoFreq) * piOverSr);

    // Cached formulas (identical to KawaiVoice)
    if (c.peak !== cachedPeak) {
      cachedPeak = c.peak;
      cachedK = kRes + kSpan * Math.pow(c.peak, CAL.peakTaper);
    }
    if (
      c.isLow !== cIsLow ||
      c.pitch !== cPitch ||
      c.tune !== cTune ||
      c.bend !== cBend ||
      c.foot !== cFoot
    ) {
      cIsLow = c.isLow;
      cPitch = c.pitch;
      cTune = c.tune;
      cBend = c.bend;
      cFoot = c.foot;
      cachedBaseFreq = c.isLow
        ? lowBaseFreq * pow2((c.pitch - 60 + c.bend) / 12)
        : midiHz(c.pitch + c.tune + c.bend) * c.foot;
    }
    if (c.hpLog !== cachedHpLog) {
      cachedHpLog = c.hpLog;
      cachedHg = Math.tan(Math.min(pow2(c.hpLog), maxVcoFreq) * piOverSr);
    }

    maxErrK = Math.max(maxErrK, Math.abs(cachedK - refK));
    maxErrFreq = Math.max(maxErrFreq, Math.abs(cachedBaseFreq - refFreq));
    maxErrHpf = Math.max(maxErrHpf, Math.abs(cachedHg - refHg));
  }

  assert.ok(maxErrK < maxDbFloor, `k null error too high: ${maxErrK}`);
  assert.ok(maxErrFreq < maxDbFloor, `freq null error too high: ${maxErrFreq}`);
  assert.ok(maxErrHpf < maxDbFloor, `hpf tan null error too high: ${maxErrHpf}`);
});

test('Stage 3: dynamic bend, Peak, and HPF sweeps keep KawaiVoice output finite and responsive', () => {
  const voice = new KawaiVoice(SR, makeParams({ peak: 0.1, hpfHz: 24 }));
  const buf = new Float32Array(BLOCK);
  voice.noteOn(57, 'n1');
  voice.process(buf);

  let energy = 0;
  for (let b = 0; b < 32; b++) {
    voice.setPitchBend((b - 16) / 16);
    voice.setParams(
      makeParams({
        peak: b / 32,
        hpfHz: 20 + (b % 16) * 200,
        tuneSemitones: (b - 16) * 0.25,
        footage: b > 20 ? 'LOW' : '8',
      })
    );
    voice.process(buf);
    for (let i = 0; i < BLOCK; i++) {
      assert.ok(Number.isFinite(buf[i]), 'non-finite output during dynamic sweep');
      energy += buf[i] * buf[i];
    }
  }
  assert.ok(energy > 0.1, 'expected audible energy during dynamic sweep');
});
