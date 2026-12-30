// Authentic Kawai RV-4 (early 1990s 4-engine stereo digital multi-effects processor)
// Official 19 algorithms from the owner's manual: 7 Reverbs, 4 Delays, 8 Modulation & EQ.
// Includes 4 routing topologies, INIT + all 50 official factory programs (P00–P49), legacy storage migration, and localStorage persistence.

export type Rv4AlgorithmId =
  | 'OFF'
  // Reverbs (7)
  | 'HALL'
  | 'ROOM'
  | 'VOCAL'
  | 'PLATE'
  | 'LIVE'
  | 'SE_REV'
  | 'GATE'
  // Delays (4)
  | 'MONO_DELAY'
  | 'TWIN_DELAY'
  | 'TRI_PARA'
  | 'TRI_SERIES'
  // Modulation & EQ (8)
  | 'ENSEMBLE'
  | 'CHORUS'
  | 'VIBRATO'
  | 'FLANGER'
  | 'PHASER'
  | 'BI_PHASE'
  | 'TREMOLO'
  | 'EQ';

export type Rv4RoutingMode = 'series' | 'parallel' | 'pair_par' | 'mix_12_34';

export type Rv4Category = 'bypass' | 'reverb' | 'delay' | 'mod' | 'eq';

export interface Rv4AlgorithmDef {
  id: Rv4AlgorithmId;
  name: string;
  shortName: string;
  category: Rv4Category;
  timeLabel: string;
  param2Label: string;
  dampLabel: string;
}

export const RV4_ALGORITHMS: Rv4AlgorithmDef[] = [
  { id: 'OFF', name: 'Thru / Bypass', shortName: 'OFF', category: 'bypass', timeLabel: 'TIME', param2Label: 'PRE', dampLabel: 'DAMP' },

  // Reverbs (7) — all include integrated section HPF & LPF
  { id: 'HALL', name: '01 · Hall Reverb', shortName: 'HALL', category: 'reverb', timeLabel: 'REV T', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'ROOM', name: '02 · Room Reverb', shortName: 'ROOM', category: 'reverb', timeLabel: 'REV T', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'VOCAL', name: '03 · Vocal Reverb', shortName: 'VOCAL', category: 'reverb', timeLabel: 'REV T', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'PLATE', name: '04 · Plate Reverb', shortName: 'PLATE', category: 'reverb', timeLabel: 'REV T', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'LIVE', name: '05 · Live Reverb', shortName: 'LIVE', category: 'reverb', timeLabel: 'REV T', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'SE_REV', name: '06 · SE Reverb', shortName: 'SE REV', category: 'reverb', timeLabel: 'TIME', param2Label: 'PRE D', dampLabel: 'HI DMP' },
  { id: 'GATE', name: '07 · Gate Reverb', shortName: 'GATE RV', category: 'reverb', timeLabel: 'GATE', param2Label: 'PRE D', dampLabel: 'HI DMP' },

  // Delays (4)
  { id: 'MONO_DELAY', name: '08 · Mono Delay', shortName: 'MONO DL', category: 'delay', timeLabel: 'TIME', param2Label: 'TONE', dampLabel: 'F.BACK' },
  { id: 'TWIN_DELAY', name: '09 · Twin Delay', shortName: 'TWIN DL', category: 'delay', timeLabel: 'TIME L', param2Label: 'TIME R', dampLabel: 'F.BACK' },
  { id: 'TRI_PARA', name: '10 · Tri Para Delay', shortName: 'TRI PAR', category: 'delay', timeLabel: 'DL3a', param2Label: 'DL3b/c', dampLabel: 'F.BACK' },
  { id: 'TRI_SERIES', name: '11 · Tri Series Delay', shortName: 'TRI SER', category: 'delay', timeLabel: 'DL4a', param2Label: 'DL4b/c', dampLabel: 'F.BACK' },

  // Modulation & EQ (8)
  { id: 'ENSEMBLE', name: '12 · Ensemble', shortName: 'ENSEMBL', category: 'mod', timeLabel: 'RATE', param2Label: 'DEPTH', dampLabel: 'SPREAD' },
  { id: 'CHORUS', name: '13 · Chorus', shortName: 'CHORUS', category: 'mod', timeLabel: 'RATE', param2Label: 'DEPTH', dampLabel: 'F.BACK' },
  { id: 'VIBRATO', name: '14 · Vibrato', shortName: 'VIBRATO', category: 'mod', timeLabel: 'RATE', param2Label: 'DEPTH', dampLabel: 'TONE' },
  { id: 'FLANGER', name: '15 · Flanger', shortName: 'FLANGE', category: 'mod', timeLabel: 'RATE', param2Label: 'RANGE', dampLabel: 'COLOR' },
  { id: 'PHASER', name: '16 · Phaser', shortName: 'PHASER', category: 'mod', timeLabel: 'SPEED', param2Label: 'DEPTH', dampLabel: 'RES' },
  { id: 'BI_PHASE', name: '17 · Bi Phase', shortName: 'BIPHASE', category: 'mod', timeLabel: 'SPEED', param2Label: 'DEPTH', dampLabel: 'RES' },
  { id: 'TREMOLO', name: '18 · Tremolo', shortName: 'TREMOLO', category: 'mod', timeLabel: 'RATE', param2Label: 'DEPTH', dampLabel: 'SHAPE' },
  { id: 'EQ', name: '19 · EQ (3-Band)', shortName: 'EQ 3B', category: 'eq', timeLabel: 'LOW', param2Label: 'MID', dampLabel: 'HIGH' },
];

export const RV4_ALGORITHM_MAP = new Map<Rv4AlgorithmId, Rv4AlgorithmDef>(
  RV4_ALGORITHMS.map((a) => [a.id, a])
);

export const RV4_ALGORITHM_GROUPS: { label: string; items: Rv4AlgorithmDef[] }[] = [
  { label: 'Reverbs (7)', items: RV4_ALGORITHMS.filter((a) => a.category === 'reverb') },
  { label: 'Delays (4)', items: RV4_ALGORITHMS.filter((a) => a.category === 'delay') },
  { label: 'Modulación y EQ (8)', items: RV4_ALGORITHMS.filter((a) => a.category === 'mod' || a.category === 'eq') },
];

export const RV4_ROUTING_OPTIONS: { id: Rv4RoutingMode; label: string; diagram: string }[] = [
  { id: 'series', label: 'SERIE', diagram: '1→2→3→4' },
  { id: 'parallel', label: 'PARALELO', diagram: '1+2+3+4' },
  { id: 'pair_par', label: '2×2 PAR', diagram: '(1→2)+(3→4)' },
  { id: 'mix_12_34', label: 'MIX', diagram: '1→(2+3)→4' },
];

export interface Rv4SectionState {
  algorithm: Rv4AlgorithmId;
  bypassed: boolean;
  /** Normalized 0..1 */
  time: number;
  param2: number;
  hiDamp: number;
  lpf: number;
  hpf: number;
  width: number;
  mix: number;
  level: number;
}

export interface Rv4State {
  /** Global RV-4 active switch (starts false = bypassed by default) */
  poweredOn: boolean;
  /** Active program id */
  programId: string;
  routing: Rv4RoutingMode;
  inputPad: 'inst' | 'line';
  masterMix: number;
  outputLevel: number;
  sections: [Rv4SectionState, Rv4SectionState, Rv4SectionState, Rv4SectionState];
}

export function createOffSection(): Rv4SectionState {
  return {
    algorithm: 'OFF',
    bypassed: true,
    time: 0.45,
    param2: 0.2,
    hiDamp: 0.45,
    lpf: 0.78,
    hpf: 0.08,
    width: 0.75,
    mix: 0.35,
    level: 0.8,
  };
}

function makeSec(
  algorithm: Rv4AlgorithmId,
  overrides: Partial<Omit<Rv4SectionState, 'algorithm'>> = {}
): Rv4SectionState {
  return {
    ...createOffSection(),
    algorithm,
    bypassed: algorithm === 'OFF',
    ...overrides,
  };
}

export interface Rv4ProgramPreset {
  id: string;
  num: string;
  name: string;
  structure?: string;
  remarks?: string;
  routing: Rv4RoutingMode;
  masterMix: number;
  sections: [Rv4SectionState, Rv4SectionState, Rv4SectionState, Rv4SectionState];
}

// Helper for single-effect presets P00–P18:
// Manual remark: "Section 1: for direct connection, Section 2-4: for mixing device".
// Loads the same algorithm into all 4 sections, enables Section 1 for immediate direct use,
// and keeps Sections 2–4 pre-loaded in bypass for independent mixer/send setups.
function makeSingleBankPreset(
  num: string,
  id: string,
  name: string,
  code: string,
  alg: Rv4AlgorithmId,
  masterMix: number,
  params: Partial<Omit<Rv4SectionState, 'algorithm'>>
): Rv4ProgramPreset {
  const s2Params = { ...params, bypassed: true, time: Math.min(1, (params.time ?? 0.45) + 0.08) };
  const s3Params = { ...params, bypassed: true, time: Math.max(0.05, (params.time ?? 0.45) - 0.1) };
  const s4Params = { ...params, bypassed: true, mix: Math.min(1, (params.mix ?? 0.4) + 0.12) };
  return {
    id,
    num,
    name,
    structure: `${code}/${code}/${code}/${code}`,
    remarks: 'Section 1: for direct connection, Section 2-4: for mixing device',
    routing: 'parallel',
    masterMix,
    sections: [
      makeSec(alg, { ...params, bypassed: false }),
      makeSec(alg, s2Params),
      makeSec(alg, s3Params),
      makeSec(alg, s4Params),
    ],
  };
}

// Complete official factory program bank transcribed from Page 4 ("RV-4 Preset Programs")
// of the Kawai RV-4 Owner's Manual / Technical Notice (P00–P49).
export const RV4_FACTORY_PROGRAMS: Rv4ProgramPreset[] = [
  {
    id: 'init',
    num: 'INIT',
    name: 'INIT BYPASS',
    structure: 'OFF/OFF/OFF/OFF',
    remarks: 'Bypass inicial (4 secciones apagadas)',
    routing: 'series',
    masterMix: 1.0,
    sections: [createOffSection(), createOffSection(), createOffSection(), createOffSection()],
  },

  // --- P00–P18: Single-algorithm presets (Sec 1 active for direct connection, Sec 2–4 loaded & bypassed) ---
  makeSingleBankPreset('P00', 'p00-hall-reverb', 'Hall Reverb', 'RV1', 'HALL', 0.88, {
    time: 0.72, param2: 0.24, hiDamp: 0.42, lpf: 0.74, hpf: 0.16, width: 0.96, mix: 0.44, level: 0.86,
  }),
  makeSingleBankPreset('P01', 'p01-vocal-reverb', 'Vocal Reverb', 'RV2', 'VOCAL', 0.88, {
    time: 0.58, param2: 0.22, hiDamp: 0.44, lpf: 0.7, hpf: 0.18, width: 0.92, mix: 0.42, level: 0.86,
  }),
  makeSingleBankPreset('P02', 'p02-room-reverb', 'Room Reverb', 'RV3', 'ROOM', 0.88, {
    time: 0.32, param2: 0.08, hiDamp: 0.54, lpf: 0.76, hpf: 0.12, width: 0.74, mix: 0.35, level: 0.9,
  }),
  makeSingleBankPreset('P03', 'p03-plate-reverb', 'Plate Reverb', 'RV4', 'PLATE', 0.88, {
    time: 0.52, param2: 0.16, hiDamp: 0.46, lpf: 0.74, hpf: 0.15, width: 0.9, mix: 0.4, level: 0.88,
  }),
  makeSingleBankPreset('P04', 'p04-live-reverb', 'Live Reverb', 'RV5', 'LIVE', 0.88, {
    time: 0.64, param2: 0.18, hiDamp: 0.38, lpf: 0.72, hpf: 0.14, width: 0.95, mix: 0.42, level: 0.86,
  }),
  makeSingleBankPreset('P05', 'p05-se-reverb', 'SE Reverb', 'RV6', 'SE_REV', 0.88, {
    time: 0.7, param2: 0.28, hiDamp: 0.3, lpf: 0.78, hpf: 0.18, width: 0.98, mix: 0.48, level: 0.85,
  }),
  makeSingleBankPreset('P06', 'p06-gate-reverb', 'Gate Reverb', 'RV7', 'GATE', 0.88, {
    time: 0.34, param2: 0.08, hiDamp: 0.26, lpf: 0.8, hpf: 0.18, width: 0.94, mix: 0.48, level: 0.9,
  }),
  makeSingleBankPreset('P07', 'p07-twin-delay', 'Twin Delay', 'DL1', 'TWIN_DELAY', 0.9, {
    time: 0.36, param2: 0.52, hiDamp: 0.44, lpf: 0.68, hpf: 0.14, width: 0.96, mix: 0.42, level: 0.88,
  }),
  makeSingleBankPreset('P08', 'p08-mono-delay', 'Mono Delay', 'DL2', 'MONO_DELAY', 0.9, {
    time: 0.38, param2: 0.58, hiDamp: 0.5, lpf: 0.66, hpf: 0.14, width: 0.5, mix: 0.42, level: 0.88,
  }),
  makeSingleBankPreset('P09', 'p09-3-para-delay', '3 Para Delay', 'DL3', 'TRI_PARA', 0.9, {
    time: 0.28, param2: 0.56, hiDamp: 0.45, lpf: 0.68, hpf: 0.14, width: 1.0, mix: 0.44, level: 0.88,
  }),
  makeSingleBankPreset('P10', 'p10-3-seri-delay', '3 Seri Delay', 'DL4', 'TRI_SERIES', 0.9, {
    time: 0.26, param2: 0.52, hiDamp: 0.42, lpf: 0.64, hpf: 0.15, width: 0.94, mix: 0.45, level: 0.88,
  }),
  makeSingleBankPreset('P11', 'p11-ensemble', 'Ensemble', 'ENS', 'ENSEMBLE', 0.92, {
    time: 0.32, param2: 0.64, hiDamp: 0.62, lpf: 0.86, hpf: 0.08, width: 1.0, mix: 0.54, level: 0.88,
  }),
  makeSingleBankPreset('P12', 'p12-chorus', 'Chorus', 'CHO', 'CHORUS', 0.92, {
    time: 0.28, param2: 0.58, hiDamp: 0.32, lpf: 0.84, hpf: 0.08, width: 0.95, mix: 0.5, level: 0.88,
  }),
  makeSingleBankPreset('P13', 'p13-vibrato', 'Vibrato', 'VIB', 'VIBRATO', 0.92, {
    time: 0.58, param2: 0.52, hiDamp: 0.58, lpf: 0.82, hpf: 0.08, width: 0.72, mix: 0.82, level: 0.88,
  }),
  makeSingleBankPreset('P14', 'p14-flanger', 'Flanger', 'FLN', 'FLANGER', 0.92, {
    time: 0.22, param2: 0.68, hiDamp: 0.58, lpf: 0.86, hpf: 0.08, width: 0.92, mix: 0.58, level: 0.88,
  }),
  makeSingleBankPreset('P15', 'p15-phaser-1', 'Phaser 1', 'PH1', 'PHASER', 0.92, {
    time: 0.26, param2: 0.72, hiDamp: 0.54, lpf: 0.86, hpf: 0.08, width: 0.94, mix: 0.58, level: 0.88,
  }),
  makeSingleBankPreset('P16', 'p16-phaser-2', 'Phaser 2', 'PH2', 'BI_PHASE', 0.92, {
    time: 0.28, param2: 0.76, hiDamp: 0.62, lpf: 0.86, hpf: 0.08, width: 1.0, mix: 0.62, level: 0.88,
  }),
  makeSingleBankPreset('P17', 'p17-tremolo', 'Tremolo', 'TRM', 'TREMOLO', 0.92, {
    time: 0.48, param2: 0.68, hiDamp: 0.4, lpf: 0.88, hpf: 0.06, width: 0.85, mix: 0.85, level: 0.9,
  }),
  makeSingleBankPreset('P18', 'p18-equalizer', 'Equalizer', 'EQ', 'EQ', 1.0, {
    time: 0.54, param2: 0.52, hiDamp: 0.58, lpf: 0.96, hpf: 0.03, width: 0.8, mix: 1.0, level: 0.88,
  }),

  // --- P19–P25: Multi-effect 4-series presets ---
  {
    id: 'p19-key-multi-1',
    num: 'P19',
    name: 'Key Multi 1',
    structure: 'EQ→DL3→CHO→RV1',
    remarks: '4-series connection for keyboard sounds',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.55, param2: 0.48, hiDamp: 0.6, lpf: 0.92, hpf: 0.06, width: 0.85, mix: 1.0, level: 0.88 }),
      makeSec('TRI_PARA', { time: 0.26, param2: 0.42, hiDamp: 0.34, lpf: 0.72, hpf: 0.14, width: 0.94, mix: 0.28, level: 0.86 }),
      makeSec('CHORUS', { time: 0.28, param2: 0.52, hiDamp: 0.28, lpf: 0.84, hpf: 0.08, width: 0.96, mix: 0.42, level: 0.86 }),
      makeSec('HALL', { time: 0.62, param2: 0.22, hiDamp: 0.44, lpf: 0.72, hpf: 0.16, width: 0.95, mix: 0.36, level: 0.86 }),
    ],
  },
  {
    id: 'p20-key-multi-2',
    num: 'P20',
    name: 'Key Multi 2',
    structure: 'PH1→EQ→CHO→RV1',
    remarks: '4-series connection for keyboard sounds',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('PHASER', { time: 0.24, param2: 0.66, hiDamp: 0.5, lpf: 0.86, hpf: 0.08, width: 0.9, mix: 0.44, level: 0.86 }),
      makeSec('EQ', { time: 0.54, param2: 0.56, hiDamp: 0.62, lpf: 0.92, hpf: 0.06, width: 0.85, mix: 1.0, level: 0.88 }),
      makeSec('CHORUS', { time: 0.26, param2: 0.5, hiDamp: 0.24, lpf: 0.84, hpf: 0.08, width: 0.96, mix: 0.38, level: 0.86 }),
      makeSec('HALL', { time: 0.64, param2: 0.24, hiDamp: 0.42, lpf: 0.72, hpf: 0.16, width: 0.96, mix: 0.36, level: 0.86 }),
    ],
  },
  {
    id: 'p21-suitcase-1',
    num: 'P21',
    name: 'Suitcase 1',
    structure: 'EQ→CHO→TRM→RV1',
    remarks: '4-series connection for electric piano sounds',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.58, param2: 0.44, hiDamp: 0.62, lpf: 0.9, hpf: 0.06, width: 0.85, mix: 1.0, level: 0.88 }),
      makeSec('CHORUS', { time: 0.24, param2: 0.54, hiDamp: 0.25, lpf: 0.82, hpf: 0.08, width: 0.94, mix: 0.4, level: 0.86 }),
      makeSec('TREMOLO', { time: 0.46, param2: 0.66, hiDamp: 0.32, lpf: 0.86, hpf: 0.06, width: 0.98, mix: 0.72, level: 0.9 }),
      makeSec('HALL', { time: 0.48, param2: 0.18, hiDamp: 0.48, lpf: 0.7, hpf: 0.16, width: 0.92, mix: 0.28, level: 0.86 }),
    ],
  },
  {
    id: 'p22-suitcase-2',
    num: 'P22',
    name: 'Suitcase 2',
    structure: 'EQ→PH2→TRM→RV1',
    remarks: '4-series connection for electric piano sounds',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.58, param2: 0.46, hiDamp: 0.6, lpf: 0.9, hpf: 0.06, width: 0.85, mix: 1.0, level: 0.88 }),
      makeSec('BI_PHASE', { time: 0.22, param2: 0.72, hiDamp: 0.58, lpf: 0.84, hpf: 0.08, width: 0.98, mix: 0.48, level: 0.86 }),
      makeSec('TREMOLO', { time: 0.44, param2: 0.62, hiDamp: 0.3, lpf: 0.86, hpf: 0.06, width: 0.98, mix: 0.68, level: 0.9 }),
      makeSec('HALL', { time: 0.5, param2: 0.18, hiDamp: 0.46, lpf: 0.72, hpf: 0.16, width: 0.94, mix: 0.3, level: 0.86 }),
    ],
  },
  {
    id: 'p23-vocal-multi',
    num: 'P23',
    name: 'Vocal Multi',
    structure: 'EQ→DL3→CHO→RV3',
    remarks: '4-series connection for vocals',
    routing: 'series',
    masterMix: 0.88,
    sections: [
      makeSec('EQ', { time: 0.46, param2: 0.56, hiDamp: 0.64, lpf: 0.92, hpf: 0.16, width: 0.75, mix: 1.0, level: 0.88 }),
      makeSec('TRI_PARA', { time: 0.24, param2: 0.38, hiDamp: 0.28, lpf: 0.7, hpf: 0.18, width: 0.88, mix: 0.24, level: 0.85 }),
      makeSec('CHORUS', { time: 0.22, param2: 0.36, hiDamp: 0.22, lpf: 0.82, hpf: 0.14, width: 0.86, mix: 0.26, level: 0.86 }),
      makeSec('ROOM', { time: 0.42, param2: 0.16, hiDamp: 0.48, lpf: 0.74, hpf: 0.18, width: 0.9, mix: 0.36, level: 0.86 }),
    ],
  },
  {
    id: 'p24-gate-and-reverb',
    num: 'P24',
    name: 'Gate & Reverb',
    structure: 'CHO→RV7→CHO→RV2',
    remarks: 'Gate reverb with chorus and room reverb',
    routing: 'series',
    masterMix: 0.88,
    sections: [
      makeSec('CHORUS', { time: 0.26, param2: 0.46, hiDamp: 0.28, lpf: 0.82, hpf: 0.1, width: 0.9, mix: 0.36, level: 0.85 }),
      makeSec('GATE', { time: 0.32, param2: 0.06, hiDamp: 0.28, lpf: 0.78, hpf: 0.16, width: 0.92, mix: 0.42, level: 0.86 }),
      makeSec('CHORUS', { time: 0.34, param2: 0.42, hiDamp: 0.22, lpf: 0.82, hpf: 0.1, width: 0.94, mix: 0.32, level: 0.84 }),
      makeSec('VOCAL', { time: 0.46, param2: 0.18, hiDamp: 0.46, lpf: 0.72, hpf: 0.18, width: 0.92, mix: 0.34, level: 0.84 }),
    ],
  },
  {
    id: 'p25-ambience',
    num: 'P25',
    name: 'Ambience',
    structure: 'DL3→DL3→DL3→DL3',
    remarks: '4 series short delay effects',
    routing: 'series',
    masterMix: 0.86,
    sections: [
      makeSec('TRI_PARA', { time: 0.04, param2: 0.14, hiDamp: 0.18, lpf: 0.76, hpf: 0.14, width: 0.92, mix: 0.3, level: 0.86 }),
      makeSec('TRI_PARA', { time: 0.06, param2: 0.18, hiDamp: 0.2, lpf: 0.72, hpf: 0.16, width: 0.95, mix: 0.28, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.08, param2: 0.2, hiDamp: 0.22, lpf: 0.68, hpf: 0.18, width: 0.98, mix: 0.26, level: 0.84 }),
      makeSec('TRI_PARA', { time: 0.1, param2: 0.24, hiDamp: 0.24, lpf: 0.64, hpf: 0.2, width: 1.0, mix: 0.24, level: 0.84 }),
    ],
  },

  // --- P26–P31: SEND/RETURN mixer bus chains ---
  {
    id: 'p26-1-bus-reverb-1',
    num: 'P26',
    name: '1 Bus Reverb 1',
    structure: 'CHO→DL3→RV3→DL3',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.26, param2: 0.48, hiDamp: 0.26, lpf: 0.82, hpf: 0.1, width: 0.94, mix: 0.38, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.2, param2: 0.36, hiDamp: 0.3, lpf: 0.7, hpf: 0.14, width: 0.96, mix: 0.3, level: 0.84 }),
      makeSec('ROOM', { time: 0.48, param2: 0.14, hiDamp: 0.5, lpf: 0.72, hpf: 0.16, width: 0.92, mix: 0.44, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.32, param2: 0.44, hiDamp: 0.32, lpf: 0.64, hpf: 0.18, width: 0.98, mix: 0.26, level: 0.84 }),
    ],
  },
  {
    id: 'p27-1-bus-reverb-2',
    num: 'P27',
    name: '1 Bus Reverb 2',
    structure: 'CHO→RV3→DL1→EQ',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.28, param2: 0.5, hiDamp: 0.28, lpf: 0.82, hpf: 0.1, width: 0.94, mix: 0.38, level: 0.85 }),
      makeSec('ROOM', { time: 0.44, param2: 0.12, hiDamp: 0.48, lpf: 0.74, hpf: 0.16, width: 0.9, mix: 0.42, level: 0.85 }),
      makeSec('TWIN_DELAY', { time: 0.28, param2: 0.42, hiDamp: 0.36, lpf: 0.66, hpf: 0.16, width: 0.96, mix: 0.3, level: 0.84 }),
      makeSec('EQ', { time: 0.44, param2: 0.54, hiDamp: 0.6, lpf: 0.9, hpf: 0.12, width: 0.9, mix: 1.0, level: 0.86 }),
    ],
  },
  {
    id: 'p28-1-bus-reverb-3',
    num: 'P28',
    name: '1 Bus Reverb 3',
    structure: 'CHO→EQ→RV4→DL3',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.24, param2: 0.44, hiDamp: 0.24, lpf: 0.84, hpf: 0.1, width: 0.92, mix: 0.36, level: 0.85 }),
      makeSec('EQ', { time: 0.46, param2: 0.58, hiDamp: 0.62, lpf: 0.92, hpf: 0.12, width: 0.86, mix: 1.0, level: 0.86 }),
      makeSec('PLATE', { time: 0.56, param2: 0.18, hiDamp: 0.42, lpf: 0.74, hpf: 0.16, width: 0.94, mix: 0.42, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.3, param2: 0.42, hiDamp: 0.3, lpf: 0.64, hpf: 0.18, width: 0.98, mix: 0.26, level: 0.84 }),
    ],
  },
  {
    id: 'p29-1-bus-reverb-4',
    num: 'P29',
    name: '1 Bus Reverb 4',
    structure: 'CHO→EQ→RV3→DL3',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.26, param2: 0.46, hiDamp: 0.26, lpf: 0.82, hpf: 0.1, width: 0.92, mix: 0.36, level: 0.85 }),
      makeSec('EQ', { time: 0.5, param2: 0.52, hiDamp: 0.56, lpf: 0.9, hpf: 0.12, width: 0.86, mix: 1.0, level: 0.86 }),
      makeSec('ROOM', { time: 0.42, param2: 0.12, hiDamp: 0.5, lpf: 0.72, hpf: 0.16, width: 0.92, mix: 0.42, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.26, param2: 0.38, hiDamp: 0.28, lpf: 0.66, hpf: 0.18, width: 0.96, mix: 0.26, level: 0.84 }),
    ],
  },
  {
    id: 'p30-1-bus-reverb-5',
    num: 'P30',
    name: '1 Bus Reverb 5',
    structure: 'EQ→CHO→RV1→TRM',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.48, param2: 0.56, hiDamp: 0.58, lpf: 0.9, hpf: 0.1, width: 0.85, mix: 1.0, level: 0.86 }),
      makeSec('CHORUS', { time: 0.26, param2: 0.5, hiDamp: 0.26, lpf: 0.82, hpf: 0.1, width: 0.94, mix: 0.38, level: 0.85 }),
      makeSec('HALL', { time: 0.62, param2: 0.22, hiDamp: 0.42, lpf: 0.72, hpf: 0.16, width: 0.96, mix: 0.42, level: 0.84 }),
      makeSec('TREMOLO', { time: 0.38, param2: 0.52, hiDamp: 0.28, lpf: 0.86, hpf: 0.08, width: 0.96, mix: 0.52, level: 0.86 }),
    ],
  },
  {
    id: 'p31-spacy-room',
    num: 'P31',
    name: 'Spacy Room',
    structure: 'CHO→TRM→DL3→RV1',
    remarks: 'for use with SEND/RETURN terminal of mixer',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.24, param2: 0.56, hiDamp: 0.32, lpf: 0.82, hpf: 0.1, width: 0.96, mix: 0.44, level: 0.85 }),
      makeSec('TREMOLO', { time: 0.34, param2: 0.58, hiDamp: 0.25, lpf: 0.84, hpf: 0.08, width: 0.98, mix: 0.58, level: 0.86 }),
      makeSec('TRI_PARA', { time: 0.34, param2: 0.48, hiDamp: 0.36, lpf: 0.66, hpf: 0.16, width: 1.0, mix: 0.36, level: 0.84 }),
      makeSec('HALL', { time: 0.76, param2: 0.28, hiDamp: 0.38, lpf: 0.7, hpf: 0.18, width: 1.0, mix: 0.46, level: 0.84 }),
    ],
  },

  // --- P32–P35: Early reflections, 6-band EQ, heavy-flanged drum ---
  {
    id: 'p32-early-ref-1',
    num: 'P32',
    name: 'Early Ref. 1',
    structure: 'DL3→DL3→DL3→DL3',
    remarks: '4 series Tri-Para delay effects',
    routing: 'series',
    masterMix: 0.88,
    sections: [
      makeSec('TRI_PARA', { time: 0.03, param2: 0.12, hiDamp: 0.2, lpf: 0.78, hpf: 0.12, width: 0.92, mix: 0.34, level: 0.86 }),
      makeSec('TRI_PARA', { time: 0.05, param2: 0.18, hiDamp: 0.22, lpf: 0.74, hpf: 0.14, width: 0.96, mix: 0.32, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.07, param2: 0.22, hiDamp: 0.25, lpf: 0.68, hpf: 0.16, width: 0.98, mix: 0.3, level: 0.84 }),
      makeSec('TRI_PARA', { time: 0.11, param2: 0.26, hiDamp: 0.28, lpf: 0.62, hpf: 0.18, width: 1.0, mix: 0.28, level: 0.84 }),
    ],
  },
  {
    id: 'p33-early-ref-2',
    num: 'P33',
    name: 'Early Ref. 2',
    structure: 'DL3→DL3→DL3→DL3',
    remarks: '4 series Tri-Para delay effects',
    routing: 'series',
    masterMix: 0.88,
    sections: [
      makeSec('TRI_PARA', { time: 0.06, param2: 0.2, hiDamp: 0.26, lpf: 0.76, hpf: 0.14, width: 0.94, mix: 0.34, level: 0.86 }),
      makeSec('TRI_PARA', { time: 0.12, param2: 0.28, hiDamp: 0.3, lpf: 0.7, hpf: 0.16, width: 0.98, mix: 0.32, level: 0.85 }),
      makeSec('TRI_PARA', { time: 0.18, param2: 0.32, hiDamp: 0.32, lpf: 0.64, hpf: 0.18, width: 1.0, mix: 0.3, level: 0.84 }),
      makeSec('TRI_PARA', { time: 0.24, param2: 0.36, hiDamp: 0.34, lpf: 0.58, hpf: 0.2, width: 1.0, mix: 0.28, level: 0.84 }),
    ],
  },
  {
    id: 'p34-6-band-eq',
    num: 'P34',
    name: '6 Band EQ',
    structure: 'EQ→EQ→EQ→EQ',
    remarks: '3band EQ + 3 types of EQ (each has different MID point setting)',
    routing: 'series',
    masterMix: 1.0,
    sections: [
      makeSec('EQ', { time: 0.56, param2: 0.44, hiDamp: 0.58, lpf: 0.96, hpf: 0.03, width: 0.82, mix: 1.0, level: 0.88 }),
      makeSec('EQ', { time: 0.5, param2: 0.56, hiDamp: 0.5, lpf: 0.96, hpf: 0.03, width: 0.82, mix: 1.0, level: 0.88 }),
      makeSec('EQ', { time: 0.5, param2: 0.46, hiDamp: 0.52, lpf: 0.96, hpf: 0.03, width: 0.82, mix: 1.0, level: 0.88 }),
      makeSec('EQ', { time: 0.52, param2: 0.54, hiDamp: 0.56, lpf: 0.96, hpf: 0.03, width: 0.82, mix: 1.0, level: 0.88 }),
    ],
  },
  {
    id: 'p35-resonant-drum',
    num: 'P35',
    name: 'Resonant Drum',
    structure: 'DL3→FLN→RV1→EQ',
    remarks: 'Heavy-flanged effects',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('TRI_PARA', { time: 0.14, param2: 0.34, hiDamp: 0.36, lpf: 0.72, hpf: 0.16, width: 0.94, mix: 0.34, level: 0.86 }),
      makeSec('FLANGER', { time: 0.2, param2: 0.86, hiDamp: 0.78, lpf: 0.86, hpf: 0.1, width: 0.96, mix: 0.68, level: 0.86 }),
      makeSec('HALL', { time: 0.48, param2: 0.14, hiDamp: 0.34, lpf: 0.74, hpf: 0.18, width: 0.94, mix: 0.34, level: 0.85 }),
      makeSec('EQ', { time: 0.56, param2: 0.42, hiDamp: 0.62, lpf: 0.9, hpf: 0.12, width: 0.9, mix: 1.0, level: 0.88 }),
    ],
  },

  // --- P36–P39: Guitar presets ---
  {
    id: 'p36-dist-guitar-1',
    num: 'P36',
    name: 'for Dist. Guitar 1',
    structure: 'EQ→DL3→DL2→RV3',
    remarks: 'for distorted electric guitar sound (good for riff play)',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.56, param2: 0.42, hiDamp: 0.58, lpf: 0.82, hpf: 0.14, width: 0.76, mix: 1.0, level: 0.88 }),
      makeSec('TRI_PARA', { time: 0.12, param2: 0.28, hiDamp: 0.26, lpf: 0.68, hpf: 0.16, width: 0.9, mix: 0.24, level: 0.86 }),
      makeSec('MONO_DELAY', { time: 0.18, param2: 0.48, hiDamp: 0.28, lpf: 0.62, hpf: 0.18, width: 0.65, mix: 0.26, level: 0.86 }),
      makeSec('ROOM', { time: 0.3, param2: 0.08, hiDamp: 0.56, lpf: 0.7, hpf: 0.18, width: 0.86, mix: 0.28, level: 0.86 }),
    ],
  },
  {
    id: 'p37-dist-guitar-2',
    num: 'P37',
    name: 'for Dist. Guitar 2',
    structure: 'EQ→FLN→DL1→RV4',
    remarks: 'for distorted electric guitar sound (good for solo play)',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.52, param2: 0.6, hiDamp: 0.62, lpf: 0.84, hpf: 0.14, width: 0.82, mix: 1.0, level: 0.88 }),
      makeSec('FLANGER', { time: 0.22, param2: 0.56, hiDamp: 0.44, lpf: 0.8, hpf: 0.1, width: 0.92, mix: 0.38, level: 0.86 }),
      makeSec('TWIN_DELAY', { time: 0.34, param2: 0.48, hiDamp: 0.46, lpf: 0.62, hpf: 0.16, width: 0.96, mix: 0.36, level: 0.86 }),
      makeSec('PLATE', { time: 0.56, param2: 0.2, hiDamp: 0.44, lpf: 0.7, hpf: 0.16, width: 0.92, mix: 0.34, level: 0.86 }),
    ],
  },
  {
    id: 'p38-guitar-multi',
    num: 'P38',
    name: 'Guitar Multi',
    structure: 'EQ→ENS→DL1→RV4',
    remarks: 'for clear electric guitar sound',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.52, param2: 0.46, hiDamp: 0.64, lpf: 0.9, hpf: 0.12, width: 0.86, mix: 1.0, level: 0.88 }),
      makeSec('ENSEMBLE', { time: 0.3, param2: 0.56, hiDamp: 0.58, lpf: 0.84, hpf: 0.1, width: 0.98, mix: 0.46, level: 0.86 }),
      makeSec('TWIN_DELAY', { time: 0.3, param2: 0.44, hiDamp: 0.4, lpf: 0.68, hpf: 0.16, width: 0.96, mix: 0.34, level: 0.86 }),
      makeSec('PLATE', { time: 0.52, param2: 0.18, hiDamp: 0.46, lpf: 0.74, hpf: 0.16, width: 0.92, mix: 0.32, level: 0.86 }),
    ],
  },
  {
    id: 'p39-cutting-guitar',
    num: 'P39',
    name: 'Cutting Guitar',
    structure: 'EQ→PH1→DL2→RV2',
    remarks: 'for clear electric guitar sound (chord-cutting)',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('EQ', { time: 0.48, param2: 0.56, hiDamp: 0.66, lpf: 0.92, hpf: 0.16, width: 0.82, mix: 1.0, level: 0.88 }),
      makeSec('PHASER', { time: 0.36, param2: 0.68, hiDamp: 0.52, lpf: 0.86, hpf: 0.1, width: 0.92, mix: 0.48, level: 0.86 }),
      makeSec('MONO_DELAY', { time: 0.16, param2: 0.58, hiDamp: 0.34, lpf: 0.7, hpf: 0.18, width: 0.65, mix: 0.28, level: 0.86 }),
      makeSec('VOCAL', { time: 0.34, param2: 0.1, hiDamp: 0.5, lpf: 0.74, hpf: 0.18, width: 0.88, mix: 0.26, level: 0.86 }),
    ],
  },

  // --- P40–P42: Clock, Sequence Delay, Simulated Gate ---
  {
    id: 'p40-clock-delay',
    num: 'P40',
    name: 'Clock Delay',
    structure: 'DL2/DL2/DL2/RV1',
    remarks: 'The delay time will be automatically set according to MIDI CLOCK time',
    routing: 'parallel',
    masterMix: 0.9,
    sections: [
      makeSec('MONO_DELAY', { time: 0.22, param2: 0.56, hiDamp: 0.46, lpf: 0.68, hpf: 0.14, width: 0.6, mix: 0.42, level: 0.86 }),
      makeSec('MONO_DELAY', { bypassed: true, time: 0.34, param2: 0.54, hiDamp: 0.44, lpf: 0.66, hpf: 0.14, width: 0.6, mix: 0.4, level: 0.84 }),
      makeSec('MONO_DELAY', { bypassed: true, time: 0.46, param2: 0.52, hiDamp: 0.42, lpf: 0.64, hpf: 0.14, width: 0.6, mix: 0.38, level: 0.84 }),
      makeSec('HALL', { time: 0.54, param2: 0.2, hiDamp: 0.44, lpf: 0.72, hpf: 0.16, width: 0.94, mix: 0.32, level: 0.84 }),
    ],
  },
  {
    id: 'p41-seq-delay',
    num: 'P41',
    name: 'Seq. Delay',
    structure: 'DL3→DL2→DL2→RV2',
    remarks: 'Combination of delay effects (Sounds like sequence riff)',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('TRI_PARA', { time: 0.24, param2: 0.44, hiDamp: 0.42, lpf: 0.7, hpf: 0.16, width: 0.96, mix: 0.38, level: 0.84 }),
      makeSec('MONO_DELAY', { time: 0.18, param2: 0.56, hiDamp: 0.44, lpf: 0.66, hpf: 0.16, width: 0.5, mix: 0.36, level: 0.84 }),
      makeSec('MONO_DELAY', { time: 0.28, param2: 0.52, hiDamp: 0.38, lpf: 0.62, hpf: 0.18, width: 0.75, mix: 0.32, level: 0.84 }),
      makeSec('VOCAL', { time: 0.4, param2: 0.14, hiDamp: 0.46, lpf: 0.72, hpf: 0.18, width: 0.92, mix: 0.28, level: 0.84 }),
    ],
  },
  {
    id: 'p42-the-gate',
    num: 'P42',
    name: 'The Gate',
    structure: 'DL2→RV7→DL1→EQ',
    remarks: 'Gate reverb effect simulated with 4-series effect combination',
    routing: 'series',
    masterMix: 0.9,
    sections: [
      makeSec('MONO_DELAY', { time: 0.08, param2: 0.64, hiDamp: 0.22, lpf: 0.76, hpf: 0.14, width: 0.7, mix: 0.3, level: 0.86 }),
      makeSec('GATE', { time: 0.38, param2: 0.06, hiDamp: 0.24, lpf: 0.8, hpf: 0.16, width: 0.96, mix: 0.56, level: 0.86 }),
      makeSec('TWIN_DELAY', { time: 0.14, param2: 0.22, hiDamp: 0.3, lpf: 0.7, hpf: 0.16, width: 0.98, mix: 0.3, level: 0.84 }),
      makeSec('EQ', { time: 0.56, param2: 0.48, hiDamp: 0.62, lpf: 0.9, hpf: 0.12, width: 0.9, mix: 1.0, level: 0.88 }),
    ],
  },

  // --- P43–P49: Dual stereo pair presets (pair_par: (1→2)+(3→4)) ---
  {
    id: 'p43-gate-gate',
    num: 'P43',
    name: 'Gate / Gate',
    structure: 'RV7→DL1/RV7→DL1',
    remarks: '2 sorts of Gate reverb (Good for stereo mixing)',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('GATE', { time: 0.28, param2: 0.06, hiDamp: 0.28, lpf: 0.8, hpf: 0.16, width: 0.9, mix: 0.48, level: 0.86 }),
      makeSec('TWIN_DELAY', { time: 0.16, param2: 0.24, hiDamp: 0.32, lpf: 0.7, hpf: 0.16, width: 0.96, mix: 0.3, level: 0.84 }),
      makeSec('GATE', { time: 0.48, param2: 0.12, hiDamp: 0.22, lpf: 0.76, hpf: 0.18, width: 0.96, mix: 0.5, level: 0.84 }),
      makeSec('TWIN_DELAY', { time: 0.24, param2: 0.34, hiDamp: 0.34, lpf: 0.66, hpf: 0.18, width: 0.98, mix: 0.32, level: 0.84 }),
    ],
  },
  {
    id: 'p44-combination-1',
    num: 'P44',
    name: 'Combination 1',
    structure: 'DL2→RV4/DL2→RV4',
    remarks: '2 sorts of reverb (Good for stereo mixing)',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('MONO_DELAY', { time: 0.16, param2: 0.6, hiDamp: 0.3, lpf: 0.72, hpf: 0.14, width: 0.6, mix: 0.3, level: 0.86 }),
      makeSec('PLATE', { time: 0.42, param2: 0.12, hiDamp: 0.48, lpf: 0.76, hpf: 0.14, width: 0.9, mix: 0.42, level: 0.86 }),
      makeSec('MONO_DELAY', { time: 0.28, param2: 0.54, hiDamp: 0.36, lpf: 0.66, hpf: 0.16, width: 0.6, mix: 0.34, level: 0.84 }),
      makeSec('PLATE', { time: 0.66, param2: 0.24, hiDamp: 0.4, lpf: 0.7, hpf: 0.18, width: 0.96, mix: 0.46, level: 0.84 }),
    ],
  },
  {
    id: 'p45-combination-2',
    num: 'P45',
    name: 'Combination 2',
    structure: 'DL1→RV1/DL3→RV4',
    remarks: '2 sorts of delay/reverb',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('TWIN_DELAY', { time: 0.32, param2: 0.46, hiDamp: 0.42, lpf: 0.68, hpf: 0.14, width: 0.96, mix: 0.38, level: 0.85 }),
      makeSec('HALL', { time: 0.66, param2: 0.24, hiDamp: 0.4, lpf: 0.72, hpf: 0.16, width: 0.96, mix: 0.42, level: 0.84 }),
      makeSec('TRI_PARA', { time: 0.24, param2: 0.44, hiDamp: 0.38, lpf: 0.7, hpf: 0.16, width: 0.98, mix: 0.38, level: 0.84 }),
      makeSec('PLATE', { time: 0.5, param2: 0.16, hiDamp: 0.46, lpf: 0.74, hpf: 0.16, width: 0.92, mix: 0.4, level: 0.84 }),
    ],
  },
  {
    id: 'p46-combination-3',
    num: 'P46',
    name: 'Combination 3',
    structure: 'CHO→RV5/ENS→RV6',
    remarks: '2 sorts of chorus/reverb',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('CHORUS', { time: 0.28, param2: 0.54, hiDamp: 0.28, lpf: 0.84, hpf: 0.08, width: 0.95, mix: 0.46, level: 0.85 }),
      makeSec('LIVE', { time: 0.58, param2: 0.18, hiDamp: 0.4, lpf: 0.74, hpf: 0.14, width: 0.94, mix: 0.4, level: 0.84 }),
      makeSec('ENSEMBLE', { time: 0.3, param2: 0.62, hiDamp: 0.6, lpf: 0.86, hpf: 0.08, width: 1.0, mix: 0.5, level: 0.84 }),
      makeSec('SE_REV', { time: 0.68, param2: 0.26, hiDamp: 0.3, lpf: 0.76, hpf: 0.18, width: 0.98, mix: 0.44, level: 0.84 }),
    ],
  },
  {
    id: 'p47-combination-4',
    num: 'P47',
    name: 'Combination 4',
    structure: 'FLN→RV1/CHO→DL3',
    remarks: '2 sorts of different effects',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('FLANGER', { time: 0.22, param2: 0.64, hiDamp: 0.54, lpf: 0.84, hpf: 0.08, width: 0.92, mix: 0.5, level: 0.85 }),
      makeSec('HALL', { time: 0.62, param2: 0.22, hiDamp: 0.42, lpf: 0.72, hpf: 0.16, width: 0.96, mix: 0.4, level: 0.84 }),
      makeSec('CHORUS', { time: 0.3, param2: 0.52, hiDamp: 0.28, lpf: 0.84, hpf: 0.08, width: 0.95, mix: 0.46, level: 0.84 }),
      makeSec('TRI_PARA', { time: 0.28, param2: 0.48, hiDamp: 0.4, lpf: 0.68, hpf: 0.16, width: 0.98, mix: 0.38, level: 0.84 }),
    ],
  },
  {
    id: 'p48-combination-5',
    num: 'P48',
    name: 'Combination 5',
    structure: 'DL2→RV1/EQ→RV2',
    remarks: '2 sorts of different effects',
    routing: 'pair_par',
    masterMix: 0.9,
    sections: [
      makeSec('MONO_DELAY', { time: 0.26, param2: 0.56, hiDamp: 0.42, lpf: 0.68, hpf: 0.14, width: 0.65, mix: 0.38, level: 0.85 }),
      makeSec('HALL', { time: 0.66, param2: 0.24, hiDamp: 0.4, lpf: 0.72, hpf: 0.16, width: 0.96, mix: 0.42, level: 0.84 }),
      makeSec('EQ', { time: 0.48, param2: 0.56, hiDamp: 0.62, lpf: 0.92, hpf: 0.12, width: 0.86, mix: 1.0, level: 0.86 }),
      makeSec('VOCAL', { time: 0.52, param2: 0.18, hiDamp: 0.44, lpf: 0.72, hpf: 0.18, width: 0.92, mix: 0.4, level: 0.84 }),
    ],
  },
  {
    id: 'p49-combination-6',
    num: 'P49',
    name: 'Combination 6',
    structure: 'EQ→DL1/EQ→CHO',
    remarks: '2 sorts of different effects',
    routing: 'pair_par',
    masterMix: 0.92,
    sections: [
      makeSec('EQ', { time: 0.54, param2: 0.48, hiDamp: 0.58, lpf: 0.92, hpf: 0.08, width: 0.86, mix: 1.0, level: 0.86 }),
      makeSec('TWIN_DELAY', { time: 0.32, param2: 0.48, hiDamp: 0.42, lpf: 0.68, hpf: 0.14, width: 0.96, mix: 0.4, level: 0.85 }),
      makeSec('EQ', { time: 0.5, param2: 0.56, hiDamp: 0.62, lpf: 0.92, hpf: 0.08, width: 0.86, mix: 1.0, level: 0.86 }),
      makeSec('CHORUS', { time: 0.28, param2: 0.58, hiDamp: 0.3, lpf: 0.84, hpf: 0.08, width: 0.96, mix: 0.48, level: 0.85 }),
    ],
  },
];

export const DEFAULT_RV4_STATE: Rv4State = {
  poweredOn: false,
  programId: 'init',
  routing: 'series',
  inputPad: 'inst',
  masterMix: 1.0,
  outputLevel: 0.88,
  sections: [createOffSection(), createOffSection(), createOffSection(), createOffSection()],
};

export const RV4_STORAGE_KEY = 'kawai100f_rv4_v1';

const LEGACY_ALG_MAP: Record<string, Rv4AlgorithmId> = {
  ECHO_2CH: 'TWIN_DELAY',
  VCO_ECHO: 'TWIN_DELAY',
  ECHO_PLATE: 'PLATE',
  VCO_PLATE: 'PLATE',
  SPLIT_EP: 'PLATE',
  ECHO_ROOM: 'ROOM',
  VCO_ROOM: 'ROOM',
  ECHO_LIVE: 'LIVE',
  ENHANCER: 'EQ',
};

function clamp01(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

export function cloneRv4State(st: Rv4State): Rv4State {
  return {
    ...st,
    sections: [
      { ...st.sections[0] },
      { ...st.sections[1] },
      { ...st.sections[2] },
      { ...st.sections[3] },
    ],
  };
}

export function applyRv4Program(prev: Rv4State, prog: Rv4ProgramPreset): Rv4State {
  return {
    ...prev,
    programId: prog.id,
    routing: prog.routing,
    masterMix: prog.masterMix,
    sections: [
      { ...prog.sections[0] },
      { ...prog.sections[1] },
      { ...prog.sections[2] },
      { ...prog.sections[3] },
    ],
  };
}

export function loadRv4State(): Rv4State {
  try {
    const raw = window.localStorage.getItem(RV4_STORAGE_KEY);
    if (!raw) return cloneRv4State(DEFAULT_RV4_STATE);
    const parsed = JSON.parse(raw) as Partial<Rv4State>;
    const validRouting = RV4_ROUTING_OPTIONS.some((r) => r.id === parsed.routing)
      ? (parsed.routing as Rv4RoutingMode)
      : 'series';
    const secs = Array.from({ length: 4 }, (_, i) => {
      const s = parsed.sections?.[i];
      if (!s) return createOffSection();
      const rawAlg = typeof s.algorithm === 'string' ? s.algorithm : 'OFF';
      const mapped = LEGACY_ALG_MAP[rawAlg] ?? (rawAlg as Rv4AlgorithmId);
      if (!RV4_ALGORITHM_MAP.has(mapped)) return createOffSection();
      return {
        algorithm: mapped,
        bypassed: Boolean(s.bypassed),
        time: clamp01(s.time, 0.45),
        param2: clamp01(s.param2, mapped === 'EQ' ? 0.5 : 0.2),
        hiDamp: clamp01(s.hiDamp, mapped === 'EQ' ? 0.5 : 0.45),
        lpf: clamp01(s.lpf, 0.78),
        hpf: clamp01(s.hpf, 0.08),
        width: clamp01(s.width, 0.75),
        mix: clamp01(s.mix, 0.35),
        level: clamp01(s.level, 0.8),
      };
    }) as [Rv4SectionState, Rv4SectionState, Rv4SectionState, Rv4SectionState];
    return {
      poweredOn: Boolean(parsed.poweredOn),
      programId: typeof parsed.programId === 'string' ? parsed.programId : 'init',
      routing: validRouting,
      inputPad: parsed.inputPad === 'line' ? 'line' : 'inst',
      masterMix: clamp01(parsed.masterMix, 1.0),
      outputLevel: clamp01(parsed.outputLevel, 0.88),
      sections: secs,
    };
  } catch {
    return cloneRv4State(DEFAULT_RV4_STATE);
  }
}

export function saveRv4State(state: Rv4State): void {
  try {
    window.localStorage.setItem(RV4_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function formatRv4Param(def: Rv4AlgorithmDef, key: keyof Rv4SectionState, value: number): string {
  if (key === 'lpf') {
    if (value >= 0.96) return 'THRU';
    const hz = 1000 * Math.pow(14, value);
    return hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${Math.round(hz)}`;
  }
  if (key === 'hpf') {
    if (value <= 0.03) return 'THRU';
    const hz = 20 * Math.pow(50, value);
    return `${Math.round(hz)}Hz`;
  }
  if (def.id === 'EQ' && (key === 'time' || key === 'param2' || key === 'hiDamp')) {
    const db = (value - 0.5) * 24;
    return `${db >= 0 ? '+' : ''}${db.toFixed(1)}dB`;
  }
  if (key === 'time') {
    if (def.id === 'GATE') return `${Math.round(120 + value * 960)}ms`;
    if (def.id === 'SE_REV') return `${(0.55 + value * 2.2).toFixed(1)}s`;
    if (def.category === 'reverb') return `${(0.15 + value * 9.85).toFixed(1)}s`;
    if (def.id === 'MONO_DELAY') return `${Math.round(25 + value * 2675)}ms`;
    if (def.id === 'TWIN_DELAY') return `${Math.round(25 + value * 975)}ms`;
    if (def.id === 'TRI_PARA' || def.id === 'TRI_SERIES') return `${Math.round(25 + value * 675)}ms`;
    if (def.category === 'mod') return `${(0.1 + value * 7.9).toFixed(1)}Hz`;
    return `${Math.round(value * 100)}%`;
  }
  if (key === 'param2') {
    if (def.category === 'reverb') return `${Math.round(value * 200)}ms`;
    if (def.id === 'TWIN_DELAY') return `${Math.round(25 + value * 975)}ms`;
    if (def.id === 'MONO_DELAY') return `${Math.round(800 + value * 11200)}Hz`;
    return `${Math.round(value * 100)}%`;
  }
  return `${Math.round(value * 100)}%`;
}
