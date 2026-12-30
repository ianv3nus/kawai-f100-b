// Complete catalog of the 11 official Teisco Mini Pedals (https://teisco.com/collections/mini-pedals)
// with authentic enclosure colors, graphic accents, knobs, and toggle switches.

export type TeiscoPedalId =
  | 'none'
  | 'flanger'
  | 'boost'
  | 'compressor'
  | 'metal-dist'
  | 'analog-delay'
  | 'vintage-dist'
  | 'dee-od'
  | 'blues-od'
  | 'analog-chorus'
  | 'phaser'
  | 'fuzz'
  | 'el-jefe-ps3'
  | 'xeisco-boost'
  | 'xeisco-delay'
  | 'xeisco-fuzz'
  | 'xeisco-overdrive'
  | 'xeisco-distortion';

export interface PedalKnobDef {
  key: string;
  label: string;
  min: number;
  max: number;
  defaultValue: number;
}

export interface PedalToggleDef {
  key: string;
  label: string;
  options: { id: string; label: string }[];
  defaultValue: string;
}

export type PedalPattern = 'waves' | 'stripes' | 'grid' | 'dots' | 'rays' | 'velcro';

export interface TeiscoPedalDef {
  id: Exclude<TeiscoPedalId, 'none'>;
  name: string;
  shortName: string;
  bgFrom: string;
  bgTo: string;
  border: string;
  accent: string;
  textColor: string;
  ledColor: string;
  pattern: PedalPattern;
  knobs: PedalKnobDef[];
  toggle?: PedalToggleDef;
  size?: 'mini' | 'large';
}

export const TEISCO_PEDALS: TeiscoPedalDef[] = [
  {
    id: 'flanger',
    name: 'Mini Flanger',
    shortName: 'FLANGER',
    bgFrom: '#7E3AF2',
    bgTo: '#4C1D95',
    border: '#A78BFA',
    accent: '#F472B6',
    textColor: '#FFFFFF',
    ledColor: '#F472B6',
    pattern: 'waves',
    knobs: [
      { key: 'rate', label: 'RATE', min: 0, max: 1, defaultValue: 0.35 },
      { key: 'color', label: 'COLOR', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'range', label: 'RANGE', min: 0, max: 1, defaultValue: 0.65 },
    ],
    toggle: {
      key: 'mode',
      label: 'MODE',
      options: [
        { id: 'hard', label: 'HARD' },
        { id: 'soft', label: 'SOFT' },
      ],
      defaultValue: 'hard',
    },
  },
  {
    id: 'boost',
    name: 'Mini Boost',
    shortName: 'BOOST',
    bgFrom: '#EC4899',
    bgTo: '#BE185D',
    border: '#F9A8D4',
    accent: '#FDE047',
    textColor: '#FFFFFF',
    ledColor: '#FDE047',
    pattern: 'rays',
    knobs: [
      { key: 'volume', label: 'VOL', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'bias', label: 'BIAS', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'treble', label: 'TREBLE', min: 0, max: 1, defaultValue: 0.58 },
    ],
  },
  {
    id: 'compressor',
    name: 'Mini Compressor',
    shortName: 'COMPRESSOR',
    bgFrom: '#6D28D9',
    bgTo: '#312E81',
    border: '#C4B5FD',
    accent: '#34D399',
    textColor: '#FFFFFF',
    ledColor: '#34D399',
    pattern: 'grid',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.6 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'sensitivity', label: 'SENS', min: 0, max: 1, defaultValue: 0.6 },
    ],
    toggle: {
      key: 'boost',
      label: 'BOOST',
      options: [
        { id: 'on', label: 'ON' },
        { id: 'off', label: 'OFF' },
      ],
      defaultValue: 'off',
    },
  },
  {
    id: 'metal-dist',
    name: 'Mini Metal Distortion',
    shortName: 'METAL DIST',
    bgFrom: '#22262C',
    bgTo: '#0B0D10',
    border: '#525964',
    accent: '#EF4444',
    textColor: '#F3F4F6',
    ledColor: '#EF4444',
    pattern: 'stripes',
    knobs: [
      { key: 'volume', label: 'VOL', min: 0, max: 1, defaultValue: 0.52 },
      { key: 'dist', label: 'DIST', min: 0, max: 1, defaultValue: 0.72 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.58 },
    ],
    toggle: {
      key: 'boost',
      label: 'BOOST',
      options: [
        { id: 'high', label: 'HI' },
        { id: 'off', label: 'OFF' },
        { id: 'low', label: 'LO' },
      ],
      defaultValue: 'off',
    },
  },
  {
    id: 'analog-delay',
    name: 'Mini Analog Delay',
    shortName: 'ANALOG DELAY',
    bgFrom: '#2563EB',
    bgTo: '#1E3A8A',
    border: '#93C5FD',
    accent: '#7DD3FC',
    textColor: '#FFFFFF',
    ledColor: '#38BDF8',
    pattern: 'dots',
    knobs: [
      { key: 'time', label: 'TIME', min: 0, max: 1, defaultValue: 0.45 },
      { key: 'echo', label: 'ECHO', min: 0, max: 1, defaultValue: 0.42 },
      { key: 'fback', label: 'F.BACK', min: 0, max: 1, defaultValue: 0.45 },
    ],
  },
  {
    id: 'vintage-dist',
    name: 'Mini Vintage Distortion',
    shortName: 'VINTAGE DIST',
    bgFrom: '#DC2626',
    bgTo: '#7F1D1D',
    border: '#FCA5A5',
    accent: '#FCD34D',
    textColor: '#FFFFFF',
    ledColor: '#FDE047',
    pattern: 'rays',
    knobs: [
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.62 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.55 },
    ],
  },
  {
    id: 'dee-od',
    name: 'Mini Dee Overdrive',
    shortName: 'DEE OD',
    bgFrom: '#D99B0E',
    bgTo: '#854D0E',
    border: '#FDE047',
    accent: '#FEF9C3',
    textColor: '#FFFFFF',
    ledColor: '#FEF08A',
    pattern: 'stripes',
    knobs: [
      { key: 'volume', label: 'VOL', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'voice', label: 'VOICE', min: 0, max: 1, defaultValue: 0.52 },
    ],
  },
  {
    id: 'blues-od',
    name: 'Mini Blues Overdrive',
    shortName: 'BLUES OD',
    bgFrom: '#0D9488',
    bgTo: '#115E59',
    border: '#5EEAD4',
    accent: '#CCFBF1',
    textColor: '#FFFFFF',
    ledColor: '#5EEAD4',
    pattern: 'waves',
    knobs: [
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.48 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.56 },
    ],
  },
  {
    id: 'analog-chorus',
    name: 'Mini Analog Chorus',
    shortName: 'CHORUS',
    bgFrom: '#0284C7',
    bgTo: '#0C4A6E',
    border: '#7DD3FC',
    accent: '#BAE6FD',
    textColor: '#FFFFFF',
    ledColor: '#38BDF8',
    pattern: 'waves',
    knobs: [
      { key: 'rate', label: 'RATE', min: 0, max: 1, defaultValue: 0.35 },
      { key: 'depth', label: 'DEPTH', min: 0, max: 1, defaultValue: 0.62 },
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.55 },
    ],
  },
  {
    id: 'phaser',
    name: 'Mini Phaser',
    shortName: 'PHASER',
    bgFrom: '#EA580C',
    bgTo: '#9A3412',
    border: '#FDBA74',
    accent: '#FFEDD5',
    textColor: '#FFFFFF',
    ledColor: '#FB923C',
    pattern: 'dots',
    knobs: [
      { key: 'speed', label: 'SPEED', min: 0, max: 1, defaultValue: 0.42 },
    ],
    toggle: {
      key: 'voice',
      label: 'MODE',
      options: [
        { id: 'vintage', label: 'VINT' },
        { id: 'modern', label: 'MOD' },
      ],
      defaultValue: 'vintage',
    },
  },
  {
    id: 'fuzz',
    name: 'Mini Fuzz',
    shortName: 'FUZZ',
    bgFrom: '#9D174D',
    bgTo: '#4C1D95',
    border: '#FBBF24',
    accent: '#FDE68A',
    textColor: '#FFFFFF',
    ledColor: '#FBBF24',
    pattern: 'velcro',
    knobs: [
      { key: 'volume', label: 'VOL', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.52 },
      { key: 'sustain', label: 'SUSTAIN', min: 0, max: 1, defaultValue: 0.7 },
    ],
  },
  {
    id: 'el-jefe-ps3',
    name: 'El Jefe PS3',
    shortName: 'EL JEFE PS3',
    bgFrom: '#2265A2',
    bgTo: '#0D3154',
    border: '#66AEE2',
    accent: '#F8FAFC',
    textColor: '#FFFFFF',
    ledColor: '#EF4444',
    pattern: 'grid',
    knobs: [
      { key: 'balance', label: 'BALANCE', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'feedback', label: 'F.BACK', min: 0, max: 1, defaultValue: 0.48 },
      { key: 'delayTime', label: 'D.TIME', min: 0, max: 1, defaultValue: 0.45 },
      { key: 'pitchA', label: 'PITCH A', min: 0, max: 1, defaultValue: 25 / 26 },
      { key: 'pitchB', label: 'PITCH B', min: 0, max: 1, defaultValue: 20 / 26 },
      { key: 'exp', label: 'EXP', min: 0, max: 1, defaultValue: 0 },
    ],
    toggle: {
      key: 'mode',
      label: 'MODE',
      options: [
        { id: '1', label: '1 · Delay 32–125ms' },
        { id: '2', label: '2 · Delay 125–500ms' },
        { id: '3', label: '3 · Delay 500–2000ms' },
        { id: '4', label: '4 · Detune' },
        { id: '5', label: '5 · Fast Pitch' },
        { id: '6', label: '6 · Slow Pitch' },
        { id: '7', label: '7 · Inverse Shimmer' },
        { id: '8', label: '8 · Detune + Detune' },
        { id: '9', label: '9 · Detune + Pitch' },
        { id: '10', label: '10 · Pitch A + B' },
        { id: '11', label: '11 · Expression' },
      ],
      defaultValue: '7',
    },
  },
  // 5 Full-Size Xeisco Reissue Pedals (authentic zinc-alloy reissue colors)
  {
    id: 'xeisco-boost',
    name: 'Xeisco Boost',
    shortName: 'X-BOOST',
    size: 'large',
    bgFrom: '#D63329',
    bgTo: '#8F1D18',
    border: '#F87171',
    accent: '#FEF08A',
    textColor: '#FFFFFF',
    ledColor: '#FDE047',
    pattern: 'grid',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.45 },
      { key: 'voltage', label: 'VOLT', min: 0, max: 1, defaultValue: 1 }, // 0 = 9V, 1 = 24V headroom
    ],
    toggle: {
      key: 'eq',
      label: 'EQ',
      options: [
        { id: 'normal', label: 'NORM' },
        { id: 'treble', label: 'TREBLE' },
        { id: 'flat', label: 'FLAT' },
      ],
      defaultValue: 'flat',
    },
  },
  {
    id: 'xeisco-delay',
    name: 'Xeisco Delay',
    shortName: 'X-DELAY',
    size: 'large',
    bgFrom: '#7ED6BC',
    bgTo: '#4FA891',
    border: '#B8F2E1',
    accent: '#99F6E4',
    textColor: '#0E2D26',
    ledColor: '#0EA5E9',
    pattern: 'waves',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'feedback', label: 'F.BACK', min: 0, max: 1, defaultValue: 0.48 },
      { key: 'time', label: 'TIME', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'depth', label: 'DEPTH', min: 0, max: 1, defaultValue: 0.35 },
      { key: 'rate', label: 'RATE', min: 0, max: 1, defaultValue: 0.4 },
    ],
    toggle: {
      key: 'modSpeed',
      label: 'MOD',
      options: [
        { id: 'slow', label: 'SLOW' },
        { id: 'fast', label: 'FAST' },
      ],
      defaultValue: 'slow',
    },
  },
  {
    id: 'xeisco-fuzz',
    name: 'Xeisco Fuzz',
    shortName: 'X-FUZZ',
    size: 'large',
    bgFrom: '#F5F3EE',
    bgTo: '#D9D3C7',
    border: '#FFFFFF',
    accent: '#F87171',
    textColor: '#1A1D21',
    ledColor: '#EF4444',
    pattern: 'rays',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.48 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.65 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
    ],
    toggle: {
      key: 'octave',
      label: 'OCTAVE',
      options: [
        { id: 'off', label: 'OFF' },
        { id: 'on', label: 'ON' },
      ],
      defaultValue: 'off',
    },
  },
  {
    id: 'xeisco-overdrive',
    name: 'Xeisco Overdrive',
    shortName: 'X-OVERDRIVE',
    size: 'large',
    bgFrom: '#FACC15',
    bgTo: '#D49E0A',
    border: '#FEF08A',
    accent: '#FEF08A',
    textColor: '#1F1803',
    ledColor: '#EF4444',
    pattern: 'stripes',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.48 },
      { key: 'bass', label: 'BASS', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'treble', label: 'TREBLE', min: 0, max: 1, defaultValue: 0.55 },
    ],
    toggle: {
      key: 'kick',
      label: 'KICK',
      options: [
        { id: 'off', label: 'OFF' },
        { id: 'on', label: 'ON' },
      ],
      defaultValue: 'off',
    },
  },
  {
    id: 'xeisco-distortion',
    name: 'Xeisco Distortion',
    shortName: 'X-DIST',
    size: 'large',
    bgFrom: '#7B3FA0',
    bgTo: '#4A2067',
    border: '#C084FC',
    accent: '#F3E8FF',
    textColor: '#FFFFFF',
    ledColor: '#E879F9',
    pattern: 'velcro',
    knobs: [
      { key: 'level', label: 'LEVEL', min: 0, max: 1, defaultValue: 0.5 },
      { key: 'gain', label: 'GAIN', min: 0, max: 1, defaultValue: 0.68 },
      { key: 'tone', label: 'TONE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'presence', label: 'PRES', min: 0, max: 1, defaultValue: 0.52 },
      { key: 'more', label: 'MORE', min: 0, max: 1, defaultValue: 0.55 },
      { key: 'tight', label: 'TIGHT', min: 0, max: 1, defaultValue: 0 }, // 0 = OFF, 1 = TIGHT
      { key: 'moreOn', label: 'MORE_SW', min: 0, max: 1, defaultValue: 0 }, // 0 = OFF, 1 = ON (2nd footswitch)
    ],
    toggle: {
      key: 'muscle',
      label: 'MUSCLE',
      options: [
        { id: 'off', label: 'OFF' },
        { id: 'on', label: 'ON' },
      ],
      defaultValue: 'off',
    },
  },
];

export const XEISCO_LARGE_PEDALS = TEISCO_PEDALS.filter((p) => p.size === 'large');
export const XEISCO_MINI_PEDALS = TEISCO_PEDALS.filter((p) => p.size !== 'large');

export const PS3_PITCH_STEPS = [
  -24, -12, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1,
  0,
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 24,
] as const;

export function formatPs3Pitch(norm: number, isDetune: boolean): string {
  const clamped = Math.max(0, Math.min(1, norm));
  if (isDetune) {
    const cents = Math.round((clamped - 0.5) * 60);
    if (cents === 0) return '0 ct';
    return `${cents > 0 ? '+' : ''}${cents} ct`;
  }
  const idx = Math.round(clamped * (PS3_PITCH_STEPS.length - 1));
  const semi = PS3_PITCH_STEPS[idx];
  if (semi === -24) return '-2 OCT';
  if (semi === 24) return '+2 OCT';
  if (semi === -12) return '-1 OCT';
  if (semi === 12) return '+1 OCT';
  if (semi === 0) return 'UNIS';
  return `${semi > 0 ? '+' : ''}${semi} st`;
}

export function formatPs3DelayMs(mode: number, norm: number): string {
  const t = Math.max(0, Math.min(1, norm));
  let ms = 0;
  if (mode === 1) ms = 32 + t * (125 - 32);
  else if (mode === 2) ms = 125 + t * (500 - 125);
  else if (mode === 3) ms = 500 + t * (2000 - 500);
  else if (mode === 7) ms = 80 + t * 520;
  else if (mode === 11) ms = t * 400;
  else ms = t * 500;
  return `${Math.round(ms)} ms`;
}

export function getPs3ModeMeta(mode: number): {
  category: string;
  pitchAActive: boolean;
  pitchBActive: boolean;
  pitchALabel: string;
  pitchBLabel: string;
  pitchADetune: boolean;
  pitchBDetune: boolean;
  delayActive: boolean;
  hasExp: boolean;
} {
  if (mode >= 1 && mode <= 3) {
    const range = mode === 1 ? '32–125 ms' : mode === 2 ? '125–500 ms' : '500–2000 ms';
    return {
      category: `DELAY (${range})`,
      pitchAActive: false,
      pitchBActive: false,
      pitchALabel: 'PITCH A',
      pitchBLabel: 'PITCH B',
      pitchADetune: false,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 4) {
    return {
      category: 'DETUNE (±30 ct)',
      pitchAActive: true,
      pitchBActive: false,
      pitchALabel: 'DETUNE',
      pitchBLabel: 'PITCH B',
      pitchADetune: true,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 5) {
    return {
      category: 'FAST PITCH SHIFT',
      pitchAActive: true,
      pitchBActive: false,
      pitchALabel: 'PITCH',
      pitchBLabel: 'PITCH B',
      pitchADetune: false,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 6) {
    return {
      category: 'SLOW PITCH SHIFT',
      pitchAActive: true,
      pitchBActive: false,
      pitchALabel: 'PITCH',
      pitchBLabel: 'PITCH B',
      pitchADetune: false,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 7) {
    return {
      category: 'INVERSE / REVERSE SHIMMER',
      pitchAActive: true,
      pitchBActive: false,
      pitchALabel: 'PITCH',
      pitchBLabel: 'PITCH B',
      pitchADetune: false,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 8) {
    return {
      category: 'DUAL DETUNE (STÉREO)',
      pitchAActive: true,
      pitchBActive: true,
      pitchALabel: 'DETUNE A',
      pitchBLabel: 'DETUNE B',
      pitchADetune: true,
      pitchBDetune: true,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 9) {
    return {
      category: 'PITCH A + DETUNE B',
      pitchAActive: true,
      pitchBActive: true,
      pitchALabel: 'PITCH A',
      pitchBLabel: 'DETUNE B',
      pitchADetune: false,
      pitchBDetune: true,
      delayActive: true,
      hasExp: false,
    };
  }
  if (mode === 10) {
    return {
      category: 'DUAL PITCH A + B',
      pitchAActive: true,
      pitchBActive: true,
      pitchALabel: 'PITCH A',
      pitchBLabel: 'PITCH B',
      pitchADetune: false,
      pitchBDetune: false,
      delayActive: true,
      hasExp: false,
    };
  }
  return {
    category: 'EXPRESSION (TALÓN → PUNTA)',
    pitchAActive: true,
    pitchBActive: true,
    pitchALabel: 'TALÓN A',
    pitchBLabel: 'PUNTA B',
    pitchADetune: false,
    pitchBDetune: false,
    delayActive: true,
    hasExp: true,
  };
}

export const TEISCO_PEDAL_MAP = new Map<string, TeiscoPedalDef>(
  TEISCO_PEDALS.map((p) => [p.id, p])
);

export interface PedalSlotState {
  id: TeiscoPedalId;
  bypassed: boolean;
  knobs: Record<string, number>;
  toggle: string;
}

export function createPedalSlot(id: TeiscoPedalId, bypassed = false): PedalSlotState {
  if (id === 'none') {
    return { id: 'none', bypassed: true, knobs: {}, toggle: '' };
  }
  const def = TEISCO_PEDAL_MAP.get(id);
  if (!def) {
    return { id: 'none', bypassed: true, knobs: {}, toggle: '' };
  }
  const knobs: Record<string, number> = {};
  for (const k of def.knobs) knobs[k.key] = k.defaultValue;
  return {
    id,
    bypassed,
    knobs,
    toggle: def.toggle?.defaultValue ?? '',
  };
}

export const PEDAL_SLOT_COUNT = 3;

export const DEFAULT_PEDAL_SLOTS: PedalSlotState[] = Array.from(
  { length: PEDAL_SLOT_COUNT },
  () => createPedalSlot('none', true)
);

export const PEDAL_STORAGE_KEY = 'kawai100f_teisco_pedals_v1';

export function loadPedalSlots(): PedalSlotState[] {
  try {
    const raw = window.localStorage.getItem(PEDAL_STORAGE_KEY);
    if (!raw) return DEFAULT_PEDAL_SLOTS.map((s) => ({ ...s, knobs: { ...s.knobs } }));
    const parsed = JSON.parse(raw) as PedalSlotState[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_PEDAL_SLOTS.map((s) => ({ ...s, knobs: { ...s.knobs } }));
    }
    return Array.from({ length: PEDAL_SLOT_COUNT }, (_, i) => {
      const slot = parsed[i];
      if (!slot || slot.id === 'none' || !TEISCO_PEDAL_MAP.has(slot.id)) {
        return createPedalSlot('none', true);
      }
      const def = TEISCO_PEDAL_MAP.get(slot.id)!;
      const knobs: Record<string, number> = {};
      for (const k of def.knobs) {
        const val = slot.knobs?.[k.key];
        knobs[k.key] = typeof val === 'number' && Number.isFinite(val) ? Math.max(k.min, Math.min(k.max, val)) : k.defaultValue;
      }
      const validToggle = def.toggle?.options.some((o) => o.id === slot.toggle)
        ? slot.toggle
        : def.toggle?.defaultValue ?? '';
      return {
        id: slot.id,
        bypassed: Boolean(slot.bypassed),
        knobs,
        toggle: validToggle,
      };
    });
  } catch {
    return DEFAULT_PEDAL_SLOTS.map((s) => ({ ...s, knobs: { ...s.knobs } }));
  }
}

export function savePedalSlots(slots: PedalSlotState[]): void {
  try {
    window.localStorage.setItem(PEDAL_STORAGE_KEY, JSON.stringify(slots.slice(0, PEDAL_SLOT_COUNT)));
  } catch {
    // ignore
  }
}
