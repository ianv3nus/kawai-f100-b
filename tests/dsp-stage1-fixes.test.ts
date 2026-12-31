import assert from 'node:assert/strict';
import test from 'node:test';
import { PhaserCore } from '../src/audio/phaser.worklet';
import { FlangerCore } from '../src/audio/flanger.worklet';
import { generateImpulseSamples, impulseCacheKey } from '../src/audio/rv4ImpulseGen';

const SR = 48000;
const BLOCK = 128;

function makeImpulseBlock(amp = 0.8): Float32Array {
  const b = new Float32Array(BLOCK);
  b[0] = amp;
  return b;
}

test('PhaserCore: 6-stage pedal, 4-stage RV-4 PHASER, and 8-stage BI_PHASE run with feedback and sleep cleanly', () => {
  const modes = [
    {
      name: 'pedal-modern',
      stages: 6,
      biPhase: false,
      invertR: false,
      rateHz: 1.5,
      depthHz: 620,
      feedback: 0.56,
      q: 1.9,
      baseStartL: 920,
      baseStartR: 920,
      baseStep: 280,
      dry: 0.65,
      wet: 0.65,
    },
    {
      name: 'rv4-phaser',
      stages: 4,
      biPhase: false,
      invertR: true,
      rateHz: 1.2,
      depthHz: 420,
      feedback: 0.64,
      q: 1.0,
      baseStartL: 880,
      baseStartR: 960,
      baseStep: 240,
      dry: 0,
      wet: 1,
    },
    {
      name: 'rv4-biphase',
      stages: 8,
      biPhase: true,
      invertR: true,
      rateHz: 0.9,
      rate2Hz: 0.9 * 0.62 + 0.08,
      depthHz: 380,
      depth2Hz: 380 * 0.85,
      feedback: 0.62,
      q: 1.0,
      baseStartL: 880,
      baseStartR: 960,
      baseStep: 240,
      dry: 0,
      wet: 1,
    },
  ];

  for (const m of modes) {
    const phaser = new PhaserCore(SR);
    phaser.setParams(m);
    const outL = new Float32Array(BLOCK);
    const outR = new Float32Array(BLOCK);
    const zero = new Float32Array(BLOCK);

    // Feed sine wave across 16 blocks to confirm feedback loop stays active and finite
    let maxPeak = 0;
    let maxStereoDiff = 0;
    for (let blk = 0; blk < 16; blk++) {
      const inL = new Float32Array(BLOCK);
      const inR = new Float32Array(BLOCK);
      for (let i = 0; i < BLOCK; i++) {
        const s = 0.4 * Math.sin((2 * Math.PI * 660 * (blk * BLOCK + i)) / SR);
        inL[i] = s;
        inR[i] = s;
      }
      phaser.processBlock(inL, inR, outL, outR, BLOCK);
      for (let i = 0; i < BLOCK; i++) {
        assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]), `${m.name} non-finite sample`);
        const p = Math.max(Math.abs(outL[i]), Math.abs(outR[i]));
        if (p > maxPeak) maxPeak = p;
        const d = Math.abs(outL[i] - outR[i]);
        if (d > maxStereoDiff) maxStereoDiff = d;
      }
    }
    assert.ok(maxPeak > 0.05, `${m.name} unexpectedly silent (peak=${maxPeak})`);
    if (m.invertR) {
      assert.ok(maxStereoDiff > 0.01, `${m.name} missing stereo difference`);
    } else {
      assert.ok(maxStereoDiff < 1e-6, `${m.name} mono mode should match L/R`);
    }

    // Feed 1.5s of silence -> must enter exact-zero sleep
    for (let blk = 0; blk < Math.ceil((SR * 1.5) / BLOCK); blk++) {
      phaser.processBlock(zero, zero, outL, outR, BLOCK);
    }
    assert.equal(phaser.isSleeping(), true, `${m.name} did not sleep`);
    phaser.processBlock(zero, zero, outL, outR, BLOCK);
    for (let i = 0; i < BLOCK; i++) {
      assert.equal(outL[i], 0);
      assert.equal(outR[i], 0);
    }

    // Wake immediately on new input
    const imp = makeImpulseBlock(0.5);
    phaser.processBlock(imp, imp, outL, outR, BLOCK);
    assert.equal(phaser.isSleeping(), false, `${m.name} did not wake`);
  }
});

test('FlangerCore: achieves sub-128-sample delay (< 1.3 ms), stays stable with feedback, and sleeps', () => {
  const flanger = new FlangerCore(SR);
  // Configure ~0.8 ms static delay (38.4 samples @ 48 kHz, well below 128-sample Web Audio clamp)
  const targetSec = 0.0008;
  flanger.setParams({
    rateHz: 0.01,
    baseSec: targetSec,
    depthSec: 0,
    fbL: 0.72,
    fbR: -0.72,
    dry: 0,
    wet: 1,
    invertR: true,
    dampHz: 18000,
  });

  const inL = makeImpulseBlock(1.0);
  const inR = makeImpulseBlock(1.0);
  const outL = new Float32Array(BLOCK);
  const outR = new Float32Array(BLOCK);
  flanger.processBlock(inL, inR, outL, outR, BLOCK);

  let peakIdxL = 0;
  let peakValL = 0;
  for (let i = 0; i < BLOCK; i++) {
    const a = Math.abs(outL[i]);
    if (a > peakValL) {
      peakValL = a;
      peakIdxL = i;
    }
  }
  const expectedSamp = Math.round(targetSec * SR); // 38 samples
  assert.ok(peakValL > 0.4, `expected clear impulse peak, got ${peakValL}`);
  assert.ok(
    Math.abs(peakIdxL - expectedSamp) <= 2,
    `expected delayed impulse near sample ${expectedSamp} (<128), got ${peakIdxL}`
  );
  // Confirm feedback echo also appears at ~2x delay with opposite polarity on R
  const secondL = outL[expectedSamp * 2];
  const secondR = outR[expectedSamp * 2];
  assert.ok(secondL > 0.1, `expected positive feedback repeat on L, got ${secondL}`);
  assert.ok(secondR < -0.1, `expected negative feedback repeat on R, got ${secondR}`);

  // Confirm sleep after 1s silence
  const zero = new Float32Array(BLOCK);
  for (let blk = 0; blk < Math.ceil((SR * 1.0) / BLOCK); blk++) {
    flanger.processBlock(zero, zero, outL, outR, BLOCK);
  }
  assert.equal(flanger.isSleeping(), true);
  flanger.processBlock(zero, zero, outL, outR, BLOCK);
  for (let i = 0; i < BLOCK; i++) {
    assert.equal(outL[i], 0);
    assert.equal(outR[i], 0);
  }
});

test('rv4ImpulseGen: same 0.1 bucket yields bit-identical IR audio and clamps out-of-range inputs', () => {
  const a = generateImpulseSamples(SR, 'hall', 0.51, 0.31, false, false);
  const b = generateImpulseSamples(SR, 'hall', 0.54, 0.34, false, false);
  assert.equal(a.key, b.key);
  assert.equal(a.length, b.length);
  assert.deepEqual(a.data[0], b.data[0]);
  assert.deepEqual(a.data[1], b.data[1]);

  // Out-of-range values clamp cleanly to 0 and 1 buckets
  assert.equal(
    impulseCacheKey(SR, 'room', -0.2, 1.4, false, false),
    impulseCacheKey(SR, 'room', 0, 1, false, false)
  );
  const c = generateImpulseSamples(SR, 'room', -0.2, 1.4, false, false);
  const d = generateImpulseSamples(SR, 'room', 0, 1, false, false);
  assert.equal(c.key, d.key);
  assert.deepEqual(c.data[0], d.data[0]);
  assert.deepEqual(c.data[1], d.data[1]);
});
