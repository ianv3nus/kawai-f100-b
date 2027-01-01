// Web MIDI + persistent CC MIDI Learn manager for every Kawai Synthesizer-100F parameter.

import { SCHEMATIC_SPECS, jisATaper, type KawaiSynthParams } from './kawaiParams';

export interface MidiParamDescriptor {
  key: keyof KawaiSynthParams;
  label: string;
  section: string;
  kind: 'continuous' | 'log' | 'jisA' | 'discrete';
  min?: number;
  max?: number;
  options?: string[];
}

export const MIDI_CONTROLLABLE_PARAMS: MidiParamDescriptor[] = [
  // ENV I
  { key: 'env1Mode', label: 'Forma ENV I', section: 'ENV I', kind: 'discrete', options: ['ad', 'adr', 'ar'] },
  {
    key: 'env1Attack',
    label: 'Attack ENV I',
    section: 'ENV I',
    kind: 'jisA',
    min: SCHEMATIC_SPECS.envAttackMinSec,
    max: SCHEMATIC_SPECS.envAttackMaxSec,
  },
  {
    key: 'env1Decay',
    label: 'Decay ENV I',
    section: 'ENV I',
    kind: 'jisA',
    min: SCHEMATIC_SPECS.envDecayMinSec,
    max: SCHEMATIC_SPECS.envDecayMaxSec,
  },
  { key: 'envTrigger', label: 'Trigger KYBD / LFO', section: 'ENV', kind: 'discrete', options: ['KYBD', 'LFO'] },

  // ENV II
  { key: 'env2Mode', label: 'Forma ENV II', section: 'ENV II', kind: 'discrete', options: ['ad', 'adr', 'ar'] },
  {
    key: 'env2Attack',
    label: 'Attack ENV II',
    section: 'ENV II',
    kind: 'jisA',
    min: SCHEMATIC_SPECS.envAttackMinSec,
    max: SCHEMATIC_SPECS.envAttackMaxSec,
  },
  {
    key: 'env2Decay',
    label: 'Decay ENV II',
    section: 'ENV II',
    kind: 'jisA',
    min: SCHEMATIC_SPECS.envDecayMinSec,
    max: SCHEMATIC_SPECS.envDecayMaxSec,
  },

  // VCO
  { key: 'footage', label: 'VCO Range (octava)', section: 'VCO', kind: 'discrete', options: ['LOW', '64', '32', '16', '8', '4', '2'] },
  { key: 'tuneSemitones', label: 'VCO Tune', section: 'VCO', kind: 'continuous', min: -7, max: 7 },
  { key: 'vcoWave', label: 'VCO Waveform', section: 'VCO', kind: 'discrete', options: ['saw', 'square'] },
  { key: 'source', label: 'Fuente (IN/VCO/NOISE)', section: 'Fuente', kind: 'discrete', options: ['AUDIO_IN', 'VCO', 'NOISE'] },

  // VCF
  { key: 'cutoffHz', label: 'VCF Cut Off', section: 'VCF', kind: 'log', min: 16, max: 20000 },
  { key: 'peak', label: 'VCF Peak (Resonancia)', section: 'VCF', kind: 'continuous', min: 0, max: 1 },

  // VCA & HPF & Volume
  { key: 'vcaInitialGain', label: 'VCA Gain', section: 'VCA', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcaModSource', label: 'VCA KYBD / ENV II', section: 'VCA', kind: 'discrete', options: ['KYBD', 'ENV2'] },
  { key: 'hpfHz', label: 'HPF Cut Off', section: 'HPF', kind: 'log', min: 10, max: 16000 },
  { key: 'masterVolume', label: 'Volume (rojo)', section: 'Salida', kind: 'continuous', min: 0, max: 1 },

  // Portamento & LFO
  { key: 'portamentoMode', label: 'Portamento Mode', section: 'Portamento', kind: 'discrete', options: ['A', 'B', 'C'] },
  { key: 'portamentoTime', label: 'Portamento Long', section: 'Portamento', kind: 'continuous', min: 0, max: 1 },
  { key: 'lfoRateHz', label: 'LFO Rate (0.03–50 Hz)', section: 'LFO', kind: 'log', min: 0.03, max: 50 },
  { key: 'lfoWave', label: 'LFO Waveform', section: 'LFO', kind: 'discrete', options: ['triangle', 'saw', 'square'] },

  // VCO Modulation
  { key: 'vcoDelayVib', label: 'VCO Delay Vib.', section: 'Mod VCO', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcoLfo', label: 'VCO LFO Amount', section: 'Mod VCO', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcoEnv', label: 'VCO ENV Amount', section: 'Mod VCO', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcoEnvSource', label: 'VCO ENV Select', section: 'Mod VCO', kind: 'discrete', options: ['ENV1', 'ENV2'] },

  // VCF Modulation
  { key: 'vcfModSource', label: 'VCF Mod Source', section: 'Mod VCF', kind: 'discrete', options: ['SAW', 'SQ', 'EXP'] },
  { key: 'vcfExp', label: 'VCF EXP / VCO FM', section: 'Mod VCF', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcfLfo', label: 'VCF LFO Amount', section: 'Mod VCF', kind: 'continuous', min: 0, max: 1 },
  { key: 'vcfEnvI', label: 'VCF ENV I Amount', section: 'Mod VCF', kind: 'continuous', min: 0, max: 1 },

  // Power & topology extras
  { key: 'mainsMode', label: 'Fuente AC (220/100/0V)', section: 'Red', kind: 'discrete', options: ['220v50', '100v60', 'clean'] },
  { key: 'mainsAmount', label: 'Nivel de corriente', section: 'Red', kind: 'continuous', min: 0, max: 1 },
  { key: 'topologyMode', label: 'VCF Original / 470 Ω', section: 'Topología', kind: 'discrete', options: ['factory', 'mod470'] },
];

export type MidiCcMap = Partial<Record<keyof KawaiSynthParams, number>>;

// Sensible hardware defaults for classic synth controllers (easily overridden by MIDI Learn)
export const DEFAULT_MIDI_CC_MAP: MidiCcMap = {
  cutoffHz: 74, // standard brightness/cutoff
  peak: 71, // standard resonance
  masterVolume: 7, // channel volume
  portamentoTime: 5, // portamento time
  lfoRateHz: 1, // mod wheel -> LFO rate (or re-learn anything)
  env1Attack: 73,
  env1Decay: 72,
};

const STORAGE_KEY = 'kawai100f_midi_cc_map_v1';

export function loadMidiCcMap(): MidiCcMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MIDI_CC_MAP };
    const parsed = JSON.parse(raw) as MidiCcMap;
    return { ...DEFAULT_MIDI_CC_MAP, ...parsed };
  } catch {
    return { ...DEFAULT_MIDI_CC_MAP };
  }
}

export function saveMidiCcMap(map: MidiCcMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function mapCcToParamValue(desc: MidiParamDescriptor, ccValue: number): KawaiSynthParams[keyof KawaiSynthParams] {
  const norm = Math.max(0, Math.min(1, ccValue / 127));
  if (desc.kind === 'discrete' && desc.options && desc.options.length > 0) {
    const idx = Math.min(desc.options.length - 1, Math.floor(norm * desc.options.length));
    return desc.options[idx] as KawaiSynthParams[keyof KawaiSynthParams];
  }
  const min = desc.min ?? 0;
  const max = desc.max ?? 1;
  if (desc.kind === 'jisA') {
    return (min + (max - min) * jisATaper(norm)) as KawaiSynthParams[keyof KawaiSynthParams];
  }
  if (desc.kind === 'log') {
    const safeMin = Math.max(0.001, min);
    return (safeMin * Math.pow(max / safeMin, norm)) as KawaiSynthParams[keyof KawaiSynthParams];
  }
  return (min + (max - min) * norm) as KawaiSynthParams[keyof KawaiSynthParams];
}

export interface MidiCallbacks {
  onNoteOn: (midiNote: number, velocity: number, channel: number, inputId: string) => void;
  onNoteOff: (midiNote: number, channel: number, inputId: string) => void;
  onAllNotesOff: (channel?: number, inputId?: string) => void;
  onPitchBend: (bipolar: number) => void; // -1 to +1
  onCc: (ccNumber: number, ccValue: number) => void;
  onDevicesChange: (devices: string[]) => void;
}

export class WebMidiManager {
  private access: MIDIAccess | null = null;
  private callbacks: MidiCallbacks;
  private connectedInputIds = new Set<string>();
  private supported = typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';

  constructor(callbacks: MidiCallbacks) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    return this.supported;
  }

  public async connect(): Promise<{ ok: boolean; error?: string; devices: string[] }> {
    if (!this.supported) {
      return { ok: false, error: 'Este navegador no soporta Web MIDI API (probá Chrome o Edge).', devices: [] };
    }
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.bindInputs();
      this.access.onstatechange = () => this.bindInputs();
      const devices = this.getDeviceNames();
      this.callbacks.onDevicesChange(devices);
      return { ok: true, devices };
    } catch {
      return { ok: false, error: 'No se pudo obtener permiso MIDI del navegador.', devices: [] };
    }
  }

  public getDeviceNames(): string[] {
    if (!this.access) return [];
    const names: string[] = [];
    this.access.inputs.forEach((input) => {
      if (input.state === 'connected') names.push(input.name || 'Dispositivo MIDI sin nombre');
    });
    return names;
  }

  private bindInputs(): void {
    if (!this.access) return;
    const nextConnected = new Set<string>();
    this.access.inputs.forEach((input) => {
      if (input.state !== 'connected') {
        input.onmidimessage = null;
        return;
      }
      nextConnected.add(input.id);
      input.onmidimessage = (evt) => this.handleMessage(evt, input.id);
    });
    // Release only notes owned by inputs that have actually disappeared.
    for (const inputId of this.connectedInputIds) {
      if (!nextConnected.has(inputId)) this.callbacks.onAllNotesOff(undefined, inputId);
    }
    this.connectedInputIds = nextConnected;
    this.callbacks.onDevicesChange(this.getDeviceNames());
  }

  private handleMessage(evt: MIDIMessageEvent, inputId: string): void {
    const data = evt.data;
    if (!data || data.length < 2) return;
    const status = data[0] & 0xf0;
    const channel = data[0] & 0x0f;
    const d1 = data[1];
    const d2 = data.length > 2 ? data[2] : 0;

    if (status === 0x90) {
      // Note On (velocity 0 = Note Off)
      if (d2 > 0) this.callbacks.onNoteOn(d1, d2 / 127, channel, inputId);
      else this.callbacks.onNoteOff(d1, channel, inputId);
    } else if (status === 0x80) {
      this.callbacks.onNoteOff(d1, channel, inputId);
    } else if (status === 0xb0) {
      // Control Change
      if (d1 === 120 || d1 === 123) {
        this.callbacks.onAllNotesOff(channel, inputId);
      } else {
        this.callbacks.onCc(d1, d2);
      }
    } else if (status === 0xe0) {
      // Pitch Bend (14-bit)
      const val = ((d2 << 7) | d1) - 8192;
      this.callbacks.onPitchBend(Math.max(-1, Math.min(1, val / 8192)));
    }
  }

  public dispose(): void {
    if (this.access) {
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
      this.access.onstatechange = null;
      this.access = null;
    }
    this.connectedInputIds.clear();
    }
  }
}
