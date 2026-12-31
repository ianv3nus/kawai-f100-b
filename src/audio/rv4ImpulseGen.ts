// Pure, deterministic Kawai RV-4 impulse response generator.
// Shared between the Web Worker (off-main-thread generation), synchronous fallback,
// and offline null/cancellation tests.

export type Rv4ImpulseKind = 'hall' | 'plate' | 'room' | 'vocal' | 'live' | 'se' | 'gate';

export interface GeneratedImpulse {
  key: string;
  sr: number;
  length: number;
  channels: number;
  data: Float32Array[];
  genMs: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function impulseCacheKey(
  sr: number,
  kind: Rv4ImpulseKind,
  revTimeNorm: number,
  hiDampNorm: number,
  lightMode: boolean,
  mono: boolean
): string {
  const rtBucket = Math.round(clamp01(revTimeNorm) * 10);
  const dpBucket = Math.round(clamp01(hiDampNorm) * 10);
  const channels = mono ? 1 : 2;
  return `${sr}:${lightMode ? 'L' : 'F'}:${channels}ch:${kind}:${rtBucket}:${dpBucket}`;
}

export function generateImpulseSamples(
  sr: number,
  kind: Rv4ImpulseKind,
  revTimeNorm: number,
  hiDampNorm: number,
  lightMode = false,
  mono = false
): GeneratedImpulse {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rtQ = Math.round(clamp01(revTimeNorm) * 10) / 10;
  const dpQ = Math.round(clamp01(hiDampNorm) * 10) / 10;
  const key = impulseCacheKey(sr, kind, rtQ, dpQ, lightMode, mono);
  const channels = mono ? 1 : 2;

  let dur =
    kind === 'gate'
      ? Math.max(0.12, 0.14 + rtQ * 0.88)
      : kind === 'se'
      ? Math.max(0.45, 0.52 + rtQ * 1.95)
      : kind === 'room'
      ? Math.max(0.3, 0.32 + rtQ * 2.2)
      : kind === 'hall'
      ? Math.max(0.6, 0.8 + rtQ * 3.8)
      : Math.max(0.4, 0.48 + rtQ * 3.8);
  if (lightMode) {
    dur = Math.min(dur, 2.2);
  }
  const length = Math.min(Math.floor(sr * dur), sr * 5);

  const randL = mulberry32(kind.charCodeAt(0) * 197 + 13);
  const randR = mulberry32(kind.charCodeAt(0) * 313 + 71);

  const alpha = 0.08 + (1 - dpQ) * 0.72;
  const density =
    kind === 'plate'
      ? 0.92
      : kind === 'hall'
      ? 0.9
      : kind === 'vocal'
      ? 0.85
      : kind === 'gate'
      ? 0.94
      : kind === 'live'
      ? 0.78
      : 0.7;

  const invLen = 1 / length;
  const gateAtkInv = 1 / (sr * 0.004);
  const seAtkInv = 1 / (sr * 0.015);
  const hallAtkInv = 1 / (sr * 0.036);
  const plateAtkInv = 1 / (sr * 0.008);
  const vocalAtkInv = 1 / (sr * 0.022);
  const liveAtkInv = 1 / (sr * 0.015);
  const roomAtkInv = 1 / (sr * 0.005);
  const tailFadeSamples = Math.min(length >> 2, Math.floor(sr * 0.02));
  const tailFadeStart = length - tailFadeSamples;

  const data: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) {
    const arr = new Float32Array(length);
    const rand = ch === 0 ? randL : randR;
    let lp = 0;
    const earlyCount = kind === 'room' ? 8 : kind === 'live' ? 12 : kind === 'hall' ? 10 : 5;
    const chPhase = ch === 0 ? 0 : 0.8;
    const seFreq = Math.PI * 5.0;

    for (let i = 0; i < length; i++) {
      const t = i * invLen;
      const white = (rand() * 2 - 1) * (rand() < density ? 1 : 0.35);

      let env: number;
      if (kind === 'gate') {
        const atk = i * gateAtkInv < 1 ? i * gateAtkInv : 1;
        env = t < 0.86 ? atk * (0.94 + 0.06 * (1 - t)) : Math.max(0, 1 - (t - 0.86) / 0.14);
      } else if (kind === 'se') {
        const atk = i * seAtkInv < 1 ? i * seAtkInv : 1;
        const swell = 0.58 + 0.42 * Math.sin(t * seFreq + chPhase);
        env = atk * swell * Math.pow(1 - t, 1.35);
      } else if (kind === 'hall') {
        const atk = i * hallAtkInv < 1 ? i * hallAtkInv : 1;
        env = atk * Math.pow(1 - t, 1.75);
      } else if (kind === 'plate') {
        const atk = i * plateAtkInv < 1 ? i * plateAtkInv : 1;
        env = atk * Math.pow(1 - t, 2.35);
      } else if (kind === 'vocal') {
        const atk = i * vocalAtkInv < 1 ? i * vocalAtkInv : 1;
        env = atk * Math.pow(1 - t, 2.1);
      } else if (kind === 'live') {
        const atk = i * liveAtkInv < 1 ? i * liveAtkInv : 1;
        env = atk * Math.pow(1 - t, 1.9);
      } else {
        const atk = i * roomAtkInv < 1 ? i * roomAtkInv : 1;
        env = atk * Math.pow(1 - t, 2.8);
      }

      // Smooth fade-out on last 20 ms prevents buffer-end truncation ticks
      if (i > tailFadeStart && tailFadeSamples > 0) {
        env *= (length - i) / tailFadeSamples;
      }

      const tailAlpha = alpha * (1 - t * dpQ * 0.78);
      lp += (tailAlpha > 0.05 ? tailAlpha : 0.05) * (white - lp);
      arr[i] = lp * env * 0.46;
    }

    // Soft 3-sample kernel for early reflections / SE taps prevents single-sample Dirac clicks
    const addSoftTap = (pos: number, amp: number) => {
      if (pos >= 1 && pos < length - 1) {
        arr[pos - 1] += amp * 0.25;
        arr[pos] += amp * 0.5;
        arr[pos + 1] += amp * 0.25;
      } else if (pos >= 0 && pos < length) {
        arr[pos] += amp;
      }
    };

    if (kind === 'se') {
      const taps = [0.06, 0.13, 0.21, 0.31, 0.44, 0.59, 0.74];
      for (let r = 0; r < taps.length; r++) {
        const jitter = (ch === 0 ? 0 : 0.018) + (rand() - 0.5) * 0.012;
        const pos = Math.floor(length * Math.min(0.95, taps[r] + jitter));
        addSoftTap(pos, (rand() * 2 - 1) * 0.4 * Math.pow(0.86, r));
      }
    } else {
      for (let r = 0; r < earlyCount; r++) {
        const spread = kind === 'hall' ? 0.022 : 0.012;
        const pos = Math.floor(sr * (0.006 + (r + rand() * 0.65) * spread));
        addSoftTap(pos, (rand() * 2 - 1) * 0.3 * Math.pow(0.84, r));
      }
    }

    // Normalize peak safely so stacking 2–4 convolvers stays clean without internal clipping
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const a = arr[i] >= 0 ? arr[i] : -arr[i];
      if (a > peak) peak = a;
    }
    if (peak > 0.72) {
      const scale = 0.72 / peak;
      for (let i = 0; i < length; i++) arr[i] *= scale;
    }

    data.push(arr);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    key,
    sr,
    length,
    channels,
    data,
    genMs: t1 - t0,
  };
}
