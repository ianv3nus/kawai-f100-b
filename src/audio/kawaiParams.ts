export type SoundSourceMode = 'AUDIO_IN' | 'VCO' | 'NOISE';
export type VcoFootage = 'LOW' | '64' | '32' | '16' | '8' | '4' | '2';
export type VcoWave = 'saw' | 'square';
export type LfoWave = 'triangle' | 'saw' | 'square';
export type EnvTriggerMode = 'KYBD' | 'LFO';
/** Panel envelope modes (owner's manual): ADR, AD and AR. */
export type EnvContourMode = 'adr' | 'ad' | 'ar';
export type PortamentoMode = 'A' | 'B' | 'C';
export type VcfTopologyMode = 'factory' | 'mod470';
export type VcoEnvSource = 'ENV1' | 'ENV2';
export type VcfModSource = 'EXP' | 'SAW' | 'SQ';
export type VcaModSource = 'KYBD' | 'ENV2';
export type MainsMode = '220v50' | '100v60' | 'clean';

export interface KawaiSynthParams {
  source: SoundSourceMode;
  footage: VcoFootage;
  vcoWave: VcoWave;
  tuneSemitones: number;
  portamentoTime: number;
  portamentoMode: PortamentoMode;

  cutoffHz: number;
  peak: number;
  vcfExp: number;
  vcfLfo: number;
  vcfEnvI: number;
  vcfModSource: VcfModSource;
  topologyMode: VcfTopologyMode;

  lfoRateHz: number;
  lfoWave: LfoWave;
  vcoDelayVib: number;
  vcoLfo: number;
  vcoEnv: number;
  vcoEnvSource: VcoEnvSource;

  envTrigger: EnvTriggerMode;
  env1Mode: EnvContourMode;
  env1Attack: number;
  env1Decay: number;

  env2Mode: EnvContourMode;
  env2Attack: number;
  env2Decay: number;

  vcaInitialGain: number;
  vcaModSource: VcaModSource;
  hpfHz: number;
  masterVolume: number;

  mainsMode: MainsMode;
  mainsAmount: number;
}

export const DEFAULT_SYNTH_PARAMS: KawaiSynthParams = {
  source: 'VCO',
  footage: '8',
  vcoWave: 'saw',
  tuneSemitones: 0,
  portamentoTime: 0.0,
  portamentoMode: 'A',

  cutoffHz: 700,
  peak: 0.36,
  vcfExp: 0.0,
  vcfLfo: 0.0,
  vcfEnvI: 0.4,
  vcfModSource: 'EXP',
  topologyMode: 'factory',

  lfoRateHz: 5.2,
  lfoWave: 'triangle',
  vcoDelayVib: 0.0,
  vcoLfo: 0.0,
  vcoEnv: 0.0,
  vcoEnvSource: 'ENV1',

  envTrigger: 'KYBD',
  env1Mode: 'adr',
  env1Attack: 0.012,
  env1Decay: 0.44,

  env2Mode: 'ar',
  env2Attack: 0.008,
  env2Decay: 0.38,

  vcaInitialGain: 0.0,
  vcaModSource: 'ENV2',
  hpfHz: 20,
  masterVolume: 0.68,

  mainsMode: 'clean',
  mainsAmount: 0.2,
};

export interface SynthPreset {
  id: string;
  name: string;
  description: string;
  params: Partial<KawaiSynthParams>;
}

export const FACTORY_PRESETS: SynthPreset[] = [
  {
    id: 'bass-100f',
    name: 'Bajo 100F',
    description: 'Diente de sierra 16′, envolvente cerrada y PEAK medio-alto.',
    params: {
      source: 'VCO', footage: '16', vcoWave: 'saw', cutoffHz: 190, peak: 0.56,
      vcfEnvI: 0.6, vcfLfo: 0, vcfExp: 0, vcoLfo: 0, vcoDelayVib: 0, vcoEnv: 0,
      env1Mode: 'adr', env1Attack: 0.008, env1Decay: 0.3,
      env2Mode: 'ar', env2Attack: 0.006, env2Decay: 0.32,
      vcaInitialGain: 0, vcaModSource: 'ENV2', hpfHz: 24,
    },
  },
  {
    id: 'self-osc',
    name: 'Autooscilación',
    description: 'PEAK al máximo (OSC) y VCA GAIN abierto para oír el lazo positivo.',
    params: {
      source: 'VCO', footage: '8', vcoWave: 'saw', cutoffHz: 520, peak: 0.98,
      vcfEnvI: 0.0, vcfLfo: 0.16, vcfExp: 0, lfoRateHz: 1.5, lfoWave: 'triangle',
      vcaInitialGain: 0.55, vcaModSource: 'KYBD', hpfHz: 16,
    },
  },
  {
    id: 'fm-lfo',
    name: 'FM LFO 50 Hz',
    description: 'Rango extremo del LFO modulando el corte del VCF en banda audible.',
    params: {
      source: 'VCO', footage: '8', vcoWave: 'square', cutoffHz: 780, peak: 0.68,
      vcfEnvI: 0.3, vcfLfo: 0.4, vcfExp: 0.25, vcfModSource: 'SAW',
      lfoRateHz: 38, lfoWave: 'triangle',
      vcaInitialGain: 0, vcaModSource: 'ENV2', hpfHz: 48,
    },
  },
  {
    id: 'noise-sweep',
    name: 'Ruido resonante',
    description: 'Selector exclusivo en NOISE con barrido de LFO lento.',
    params: {
      source: 'NOISE', cutoffHz: 900, peak: 0.85, vcfEnvI: 0.15,
      vcfLfo: 0.45, lfoRateHz: 0.35, lfoWave: 'triangle',
      vcaInitialGain: 0.52, hpfHz: 36,
    },
  },
  {
    id: 'residual-test',
    name: 'PEAK mínimo',
    description: 'Alterná Original vs 470 Ω (mod.) para oír la resonancia residual.',
    params: {
      source: 'VCO', footage: '16', vcoWave: 'saw', cutoffHz: 620, peak: 0.0,
      vcfEnvI: 0.3, vcfLfo: 0.2, lfoRateHz: 0.8, lfoWave: 'triangle',
      vcaInitialGain: 0.42, vcaModSource: 'KYBD', hpfHz: 20,
    },
  },
];

export type VoiceMessage =
  | { type: 'params'; params: KawaiSynthParams }
  | { type: 'noteOn'; midi: number; id: string }
  | { type: 'noteOff'; id: string | number }
  | { type: 'allNotesOff' }
  | { type: 'bend'; value: number }
  | { type: 'dispose' };

/** Verified component constants from Kawai Synthesizer-100F Service Manual pp. 4–5. */
export const SCHEMATIC_SPECS = {
  /** ENV I / ENV II printed timing ranges (2 MΩ A pots + 1.8 kΩ + 1 µF). */
  envAttackMinSec: 0.004,
  envAttackMaxSec: 4.5,
  envDecayMinSec: 0.006,
  envDecayMaxSec: 6.0,
  /** Delay Vibrato ramp printed on p. 4 waveform (KEY ON -> 530 mV). */
  delayVibDelaySec: 0.34,
  /** LFO wiper voltage bounds: +15 V -> 68 kΩ -> 50 kΩ(A) -> 1.2 kΩ -> -15 V. */
  lfoWiperMinV: -14.7,
  lfoWiperMaxV: -2.11,
  /** VCO TUNE wiper voltage bounds: +10 V -> 140 kΩ -> 10 kΩ(B) -> GND. */
  tuneWiperMaxV: 0.667,
  /** VCF PEAK feedback coupling: 10 µF + 100 kΩ(A) (calibrated to 4 Hz max for 100 Hz tracking). */
  peakFbHpMinHz: 0.16,
  peakFbHpCalMaxHz: 4.0,
  /** HPF RC network: 0.0033 µF + 2 MΩ(A) + 1 kΩ (RC: 24.1 Hz–48.2 kHz; 16.1 kHz at 3 kΩ / x≈0.92). */
  hpfCapF: 3.3e-9,
  hpfMinR: 1000,
  hpfPotR: 2_000_000,
  hpfPanelMinHz: 10,
  hpfPanelMaxHz: 16000,
  /** VCA GAIN divider: 50 kΩ(B) between 0 V and +10 V loaded by 470 kΩ. */
  vcaPotKohm: 50,
  vcaLoadKohm: 470,
  /** Portamento RC network (p. 4): 560 kΩ + 2 MΩ(A) charging 2× 1 µF film caps in parallel (C_eq = 2 µF). */
  portaFixedR: 560_000,
  portaPotR: 2_000_000,
  portaCapF: 2e-6,
  /** Output divider ratio LOW OUT / HIGH OUT: 1 kΩ / (33 kΩ + 1 kΩ) ≈ -30.6 dB. */
  lowOutAttenuation: 1 / 34,
} as const;

/** JIS Type A (audio/log) taper exponent: 0.5^2.737 ≈ 0.15 (15% resistance at midpoint). */
export const JIS_A_EXP = Math.log(0.15) / Math.log(0.5);

export function jisATaper(norm: number): number {
  const x = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  return Math.pow(x, JIS_A_EXP);
}

export function jisAInverse(ratio: number): number {
  const y = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
  return Math.pow(y, 1 / JIS_A_EXP);
}

/** Two-segment carbon-track approximation of JIS Type A (0.30x up to 50%, 0.15 + 1.70(x-0.5) above). */
export function jisATaperSegmented(norm: number): number {
  const x = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  return x <= 0.5 ? 0.3 * x : 0.15 + 1.7 * (x - 0.5);
}

/** LFO 50 kΩ(A) wiper voltage between -14.698 V and -2.114 V (no additional load). */
export function lfoWiperVoltage(norm: number, model: 'continuous' | 'segmented' = 'continuous'): number {
  const f = model === 'segmented' ? jisATaperSegmented(norm) : jisATaper(norm);
  return SCHEMATIC_SPECS.lfoWiperMinV + (SCHEMATIC_SPECS.lfoWiperMaxV - SCHEMATIC_SPECS.lfoWiperMinV) * f;
}

/** VCA GAIN 50 kΩ(B) normalized output accounting for the 470 kΩ load sag (≈ 0.487 at midpoint). */
export function vcaGainLoaded(norm: number): number {
  const x = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  const rL = SCHEMATIC_SPECS.vcaLoadKohm;
  const rP = SCHEMATIC_SPECS.vcaPotKohm;
  return (x * rL) / (rL + rP * x * (1 - x));
}

/** Portamento RC time constant in seconds: (560 kΩ + 2 MΩ·f_A(x)) × 2 µF (1.12 s to 5.12 s). */
export function portamentoTauSec(norm: number): number {
  const r = SCHEMATIC_SPECS.portaFixedR + SCHEMATIC_SPECS.portaPotR * jisATaper(norm);
  return r * SCHEMATIC_SPECS.portaCapF;
}

/** HPF passive 1st-order RC resistance: R(x) = 1 kΩ + 2 MΩ·(1 - x)^JIS_A_EXP. */
export function hpfResistanceOhm(norm: number): number {
  const x = norm < 0 ? 0 : norm > 1 ? 1 : norm;
  return SCHEMATIC_SPECS.hpfMinR + SCHEMATIC_SPECS.hpfPotR * jisATaper(1 - x);
}

/** Theoretical HPF RC corner (24.1 Hz at x=0 to 48.2 kHz at x=1; 16.1 kHz at R=3 kΩ / x≈0.92). */
export function hpfRcHz(norm: number): number {
  return 1 / (2 * Math.PI * hpfResistanceOhm(norm) * SCHEMATIC_SPECS.hpfCapF);
}

export function hpfHzToRcNorm(hz: number): number {
  const minRc = 1 / (2 * Math.PI * (SCHEMATIC_SPECS.hpfMinR + SCHEMATIC_SPECS.hpfPotR) * SCHEMATIC_SPECS.hpfCapF);
  const maxRc = 1 / (2 * Math.PI * SCHEMATIC_SPECS.hpfMinR * SCHEMATIC_SPECS.hpfCapF);
  const safeHz = hz < minRc ? minRc : hz > maxRc ? maxRc : hz;
  const r = 1 / (2 * Math.PI * safeHz * SCHEMATIC_SPECS.hpfCapF);
  return 1 - jisAInverse((r - SCHEMATIC_SPECS.hpfMinR) / SCHEMATIC_SPECS.hpfPotR);
}

export function normToAttack(norm: number): number {
  return (
    SCHEMATIC_SPECS.envAttackMinSec +
    (SCHEMATIC_SPECS.envAttackMaxSec - SCHEMATIC_SPECS.envAttackMinSec) * jisATaper(norm)
  );
}

export function attackToNorm(sec: number): number {
  return jisAInverse(
    (sec - SCHEMATIC_SPECS.envAttackMinSec) /
      (SCHEMATIC_SPECS.envAttackMaxSec - SCHEMATIC_SPECS.envAttackMinSec)
  );
}

export function normToDecay(norm: number): number {
  return (
    SCHEMATIC_SPECS.envDecayMinSec +
    (SCHEMATIC_SPECS.envDecayMaxSec - SCHEMATIC_SPECS.envDecayMinSec) * jisATaper(norm)
  );
}

export function decayToNorm(sec: number): number {
  return jisAInverse(
    (sec - SCHEMATIC_SPECS.envDecayMinSec) /
      (SCHEMATIC_SPECS.envDecayMaxSec - SCHEMATIC_SPECS.envDecayMinSec)
  );
}

