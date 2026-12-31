import {
  DEFAULT_SYNTH_PARAMS,
  FACTORY_PRESETS,
  normToAttack,
  normToDecay,
  type KawaiSynthParams,
  type SynthPreset,
} from './kawaiParams';

export type PresetSource = 'manual' | 'factory' | 'user';

export interface BankPreset extends SynthPreset {
  source: PresetSource;
  page?: string;
  keyHint?: string;
  manualVolume?: number;
  updatedAt?: number;
}

export const USER_PRESETS_STORAGE_KEY = 'kawai100f_user_presets_v1';
export const LEGACY_USER_PATCH_KEY = 'kawai100f_user_patch_v2';

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Convert physical Kawai 100F fader markings (0..10) to engine units using schematic tapers. */
const faderAttack = (v: number) => round3(normToAttack(v / 10));
const faderDecay = (v: number) => round3(normToDecay(v / 10));
const faderCutoff = (v: number) => Math.round(16 * Math.pow(20000 / 16, v / 10));
const faderHpf = (v: number) => Math.round(10 * Math.pow(16000 / 10, v / 10));
const faderLfo = (v: number) => round3(0.03 * Math.pow(50 / 0.03, v / 10));
const faderTune = (v: number) => round1(((v - 5) / 5) * 7);
const faderUnit = (v: number) => round3(v / 10);

/**
 * Original paper registrations from Kawai Synthesizer-100F Owner's Manual
 * Section 6 "Registrations Guide", printed pages 20–24 (PDF pages 21–25).
 * Printed p. 25 is Specifications (not a preset).
 * masterVolume is intentionally omitted so switching presets does not cause
 * sudden level drops; original panel VOLUME (2 or 3) is recorded in manualVolume.
 */
export const MANUAL_REGISTRATION_PRESETS: BankPreset[] = [
  {
    id: 'manual-horn',
    name: 'Horn',
    source: 'manual',
    page: 'p. 20',
    manualVolume: 2,
    description: 'Corno cálido con diente de sierra 16′, vibrato retardado y apertura de filtro ENV I.',
    params: {
      source: 'VCO',
      footage: '16',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'B',
      portamentoTime: faderUnit(0),
      cutoffHz: faderCutoff(4),
      peak: faderUnit(0),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(0),
      vcfEnvI: faderUnit(6),
      lfoRateHz: faderLfo(5),
      lfoWave: 'square',
      vcoDelayVib: faderUnit(2),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(4),
      env1Decay: faderDecay(2),
      env2Mode: 'ar',
      env2Attack: faderAttack(0),
      env2Decay: faderDecay(2),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-shakuhachi',
    name: 'Shakuhachi',
    source: 'manual',
    page: 'p. 20',
    manualVolume: 3,
    description: 'Flauta de bambú con ataque progresivo, portamento legato y LFO sutil al VCF.',
    params: {
      source: 'VCO',
      footage: '16',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'B',
      portamentoTime: faderUnit(2),
      cutoffHz: faderCutoff(3),
      peak: faderUnit(0),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(2),
      vcfEnvI: faderUnit(6),
      lfoRateHz: faderLfo(5),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(3),
      env1Decay: faderDecay(2),
      env2Mode: 'ar',
      env2Attack: faderAttack(2),
      env2Decay: faderDecay(2),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-accordion',
    name: 'Accordion',
    source: 'manual',
    page: 'p. 21',
    manualVolume: 3,
    description: 'Onda cuadrada 16′ modulando el VCF en diente de sierra para el timbre nasal de lengüeta.',
    params: {
      source: 'VCO',
      footage: '16',
      vcoWave: 'square',
      tuneSemitones: faderTune(5),
      portamentoMode: 'C',
      portamentoTime: faderUnit(0),
      cutoffHz: 200,
      peak: faderUnit(6),
      vcfModSource: 'SAW',
      vcfExp: faderUnit(8),
      vcfLfo: faderUnit(1),
      vcfEnvI: faderUnit(0),
      lfoRateHz: faderLfo(5),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(0),
      env2Mode: 'ar',
      env2Attack: faderAttack(2),
      env2Decay: faderDecay(0),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-violin',
    name: 'Violin',
    source: 'manual',
    page: 'p. 21',
    manualVolume: 2,
    description: 'Cuerda 8′ con portamento modo C, vibrato retardado y HPF adaptado para conservar el cuerpo.',
    params: {
      source: 'VCO',
      footage: '8',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'C',
      portamentoTime: faderUnit(4),
      cutoffHz: faderCutoff(8.7),
      peak: faderUnit(6),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(0),
      vcfEnvI: faderUnit(0),
      lfoRateHz: faderLfo(4),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(2),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(0),
      env2Mode: 'ar',
      env2Attack: faderAttack(3),
      env2Decay: faderDecay(1),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: 220,
    },
  },
  {
    id: 'manual-glockenspiel',
    name: 'Glocken-Spiel',
    source: 'manual',
    page: 'p. 22',
    manualVolume: 3,
    description: 'Registro agudo 2′ percusivo con envolventes ADR (deja sonar la campana al soltar) y PEAK medio-alto.',
    params: {
      source: 'VCO',
      footage: '2',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'C',
      portamentoTime: faderUnit(0),
      cutoffHz: faderCutoff(6),
      peak: faderUnit(6.6),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(0),
      vcfEnvI: faderUnit(6),
      lfoRateHz: faderLfo(0),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'adr',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(2),
      env2Mode: 'adr',
      env2Attack: faderAttack(0),
      env2Decay: faderDecay(6),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-wind',
    name: 'Wind',
    source: 'manual',
    page: 'p. 22',
    keyHint: 'Tecla F2',
    manualVolume: 3,
    description: 'Viento continuo con fuente NOISE, VCA abierto al máximo y barrido lento de LFO.',
    params: {
      source: 'NOISE',
      footage: '8',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'B',
      portamentoTime: faderUnit(2),
      cutoffHz: faderCutoff(4),
      peak: faderUnit(8),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(6),
      vcfEnvI: faderUnit(4),
      lfoRateHz: faderLfo(1),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(0),
      env2Mode: 'ar',
      env2Attack: faderAttack(0),
      env2Decay: faderDecay(0),
      vcaInitialGain: faderUnit(10),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-cats-cry',
    name: 'Cats Cry',
    source: 'manual',
    page: 'p. 23',
    keyHint: 'Tecla F2',
    manualVolume: 2,
    description: 'Maullido expresivo con ENV I sobre afinación y filtro, PEAK alto y portamento largo.',
    params: {
      source: 'VCO',
      footage: '8',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'B',
      portamentoTime: faderUnit(10),
      cutoffHz: faderCutoff(4),
      peak: faderUnit(8),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(0),
      vcfEnvI: faderUnit(7),
      lfoRateHz: faderLfo(5),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(3),
      vcoEnvSource: 'ENV1',
      envTrigger: 'KYBD',
      env1Mode: 'adr',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(6),
      env2Mode: 'adr',
      env2Attack: faderAttack(6),
      env2Decay: faderDecay(6),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-siren',
    name: 'Siren',
    source: 'manual',
    page: 'p. 23',
    keyHint: 'Tecla F2',
    manualVolume: 2,
    description: 'Sirena cíclica con disparo LFO TRIG y rampa de ENV I hacia el VCO.',
    params: {
      source: 'VCO',
      footage: '16',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'A',
      portamentoTime: faderUnit(2),
      cutoffHz: faderCutoff(6),
      peak: faderUnit(4.8),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(0),
      vcfLfo: faderUnit(0),
      vcfEnvI: faderUnit(3),
      lfoRateHz: 0.25,
      lfoWave: 'square',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(5),
      vcoEnvSource: 'ENV1',
      envTrigger: 'LFO',
      env1Mode: 'ad',
      env1Attack: 1.0,
      env1Decay: 1.2,
      env2Mode: 'ar',
      env2Attack: faderAttack(2),
      env2Decay: faderDecay(2),
      vcaInitialGain: faderUnit(0),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
  {
    id: 'manual-locomotive',
    name: 'Locomotive',
    source: 'manual',
    page: 'p. 24',
    keyHint: 'Tecla F2',
    manualVolume: 3,
    description: 'Locomotora a vapor (ruido): NOISE modulado por VCO LOW y LFO, con HPF/VCF calibrados para sonar continuo.',
    params: {
      source: 'NOISE',
      footage: 'LOW',
      vcoWave: 'saw',
      tuneSemitones: faderTune(5),
      portamentoMode: 'B',
      portamentoTime: faderUnit(2),
      cutoffHz: 900,
      peak: faderUnit(0),
      vcfModSource: 'SQ',
      vcfExp: faderUnit(4),
      vcfLfo: faderUnit(6),
      vcfEnvI: faderUnit(0),
      lfoRateHz: 1.5,
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(6),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(0),
      env2Mode: 'ar',
      env2Attack: faderAttack(0),
      env2Decay: faderDecay(0),
      vcaInitialGain: faderUnit(10),
      vcaModSource: 'ENV2',
      hpfHz: 320,
    },
  },
  {
    id: 'manual-motorbicycle',
    name: 'Motorbicycle',
    source: 'manual',
    page: 'p. 24',
    manualVolume: 2,
    description: 'Autooscilación del VCF (AUDIO IN sin señal) modulada por VCO LOW y LFO a 50 Hz. Usá TUNE como acelerador.',
    params: {
      source: 'AUDIO_IN',
      footage: 'LOW',
      vcoWave: 'saw',
      tuneSemitones: faderTune(6.8),
      portamentoMode: 'A',
      portamentoTime: faderUnit(10),
      cutoffHz: faderCutoff(2),
      peak: faderUnit(10),
      vcfModSource: 'SAW',
      vcfExp: faderUnit(5),
      vcfLfo: faderUnit(5),
      vcfEnvI: faderUnit(3),
      lfoRateHz: faderLfo(10),
      lfoWave: 'triangle',
      vcoDelayVib: faderUnit(0),
      vcoLfo: faderUnit(0),
      vcoEnv: faderUnit(0),
      vcoEnvSource: 'ENV2',
      envTrigger: 'KYBD',
      env1Mode: 'ar',
      env1Attack: faderAttack(0),
      env1Decay: faderDecay(0),
      env2Mode: 'ar',
      env2Attack: faderAttack(0),
      env2Decay: faderDecay(0),
      vcaInitialGain: faderUnit(10),
      vcaModSource: 'ENV2',
      hpfHz: faderHpf(0),
    },
  },
];

export const FACTORY_BANK_PRESETS: BankPreset[] = FACTORY_PRESETS.map((p) => ({
  ...p,
  source: 'factory' as const,
}));

export function loadUserPresets(): BankPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(USER_PRESETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && item.params)
          .map((item) => ({
            id: item.id,
            name: item.name,
            description: typeof item.description === 'string' ? item.description : 'Preset guardado por el usuario.',
            source: 'user' as const,
            updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
            params: { ...DEFAULT_SYNTH_PARAMS, ...item.params },
          }));
      }
    }

    // One-time migration from the previous single-slot user patch.
    const legacyRaw = window.localStorage.getItem(LEGACY_USER_PATCH_KEY);
    if (legacyRaw) {
      const legacyParams = JSON.parse(legacyRaw) as Partial<KawaiSynthParams>;
      if (legacyParams && typeof legacyParams === 'object') {
        const migrated: BankPreset[] = [
          {
            id: 'user-migrated-1',
            name: 'Patch guardado',
            description: 'Migrado automáticamente del guardado anterior.',
            source: 'user',
            updatedAt: Date.now(),
            params: { ...DEFAULT_SYNTH_PARAMS, ...legacyParams },
          },
        ];
        window.localStorage.setItem(USER_PRESETS_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveUserPresets(presets: BankPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore quota errors
  }
}

export function createUserPreset(
  name: string,
  params: KawaiSynthParams,
  description?: string
): BankPreset {
  const cleanName = name.trim() || 'Nuevo preset';
  const cleanDesc = description?.trim() || 'Preset propio.';
  return {
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    description: cleanDesc,
    source: 'user',
    updatedAt: Date.now(),
    params: { ...params },
  };
}

export function updateUserPresetParams(
  list: BankPreset[],
  id: string,
  params: KawaiSynthParams
): BankPreset[] {
  return list.map((p) =>
    p.id === id ? { ...p, params: { ...params }, updatedAt: Date.now() } : p
  );
}

export function renameUserPreset(
  list: BankPreset[],
  id: string,
  name: string,
  description?: string
): BankPreset[] {
  const cleanName = name.trim();
  if (!cleanName) return list;
  return list.map((p) =>
    p.id === id
      ? {
          ...p,
          name: cleanName,
          description: description !== undefined ? description.trim() || p.description : p.description,
          updatedAt: Date.now(),
        }
      : p
  );
}

export function deleteUserPreset(list: BankPreset[], id: string): BankPreset[] {
  return list.filter((p) => p.id !== id);
}

export function formatPresetSpec(params: Partial<KawaiSynthParams>): string {
  const parts: string[] = [];
  if (params.source === 'NOISE') {
    parts.push('NOISE');
  } else if (params.source === 'AUDIO_IN') {
    parts.push('AUDIO IN');
  } else {
    const wave = params.vcoWave === 'square' ? 'Cuadrada' : 'Sierra';
    const ft = params.footage === 'LOW' ? 'LOW' : `${params.footage ?? '8'}′`;
    parts.push(`${ft} ${wave}`);
  }
  if (typeof params.cutoffHz === 'number') {
    const hz = params.cutoffHz >= 1000 ? `${(params.cutoffHz / 1000).toFixed(1)} kHz` : `${Math.round(params.cutoffHz)} Hz`;
    parts.push(`VCF ${hz}`);
  }
  if (typeof params.peak === 'number' && params.peak >= 0.05) {
    parts.push(`PEAK ${Math.round(params.peak * 100)}%`);
  }
  if (params.envTrigger === 'LFO') {
    parts.push('LFO TRIG');
  }
  if (typeof params.vcaInitialGain === 'number' && params.vcaInitialGain >= 0.9) {
    parts.push('VCA abierto');
  }
  return parts.join(' · ');
}
