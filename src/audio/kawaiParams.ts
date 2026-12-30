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
  portamentoTime: 0.08,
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

  mainsMode: '220v50',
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
