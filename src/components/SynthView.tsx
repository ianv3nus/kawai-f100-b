import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Save, FolderOpen, Image as ImageIcon, X, Sliders, Cable, VolumeX } from 'lucide-react';
import {
  DEFAULT_SYNTH_PARAMS,
  Kawai100FEngine,
  type EnvContourMode,
  type EnvTriggerMode,
  type KawaiSynthParams,
  type LfoWave,
  type MainsMode,
  type PortamentoMode,
  type SoundSourceMode,
  type SynthPreset,
  type VcaModSource,
  type VcfModSource,
  type VcoEnvSource,
  type VcoFootage,
  type VcoWave,
} from '../audio/kawai100fEngine';
import {
  attackToNorm,
  decayToNorm,
  hpfHzToRcNorm,
  hpfRcHz,
  hpfResistanceOhm,
  lfoWiperVoltage,
  normToAttack,
  normToDecay,
  portamentoTauSec,
  vcaGainLoaded,
} from '../audio/kawaiParams';
import {
  FACTORY_BANK_PRESETS,
  MANUAL_REGISTRATION_PRESETS,
  createUserPreset,
  deleteUserPreset,
  loadUserPresets,
  renameUserPreset,
  saveUserPresets,
  updateUserPresetParams,
  type BankPreset,
} from '../audio/presetBank';
import { PresetBankModal } from './PresetBankModal';
import {
  DEFAULT_MIDI_CC_MAP,
  MIDI_CONTROLLABLE_PARAMS,
  WebMidiManager,
  loadMidiCcMap,
  mapCcToParamValue,
  saveMidiCcMap,
  type MidiCcMap,
} from '../audio/midiController';
import {
  loadPedalSlots,
  savePedalSlots,
  type PedalSlotState,
} from '../audio/teiscoPedals';
import { TeiscoPedalboard } from './TeiscoPedalboard';
import {
  loadRv4State,
  saveRv4State,
  type Rv4State,
} from '../audio/kawaiRv4';
import { KawaiRv4Rack } from './KawaiRv4Rack';
import { AudioPerfMeter } from './AudioPerfMeter';

const FOOTAGES: VcoFootage[] = ['LOW', '64', '32', '16', '8', '4', '2'];

const CHASSIS_NATURAL_W = 1404;
const CHASSIS_NATURAL_H = 668;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const IS_BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];

// FL Studio typing-keyboard split (uses physical e.code so Latin/Spanish layouts match piano geometry!)
const FL_STUDIO_BINDINGS: { code: string; label: string; semitoneOffset: number; row: 'lower' | 'upper' }[] = [
  // Lower octave: Z–M (C..B) + , L . ; / (C..E next octave)
  { code: 'KeyZ', label: 'Z', semitoneOffset: 0, row: 'lower' },
  { code: 'KeyS', label: 'S', semitoneOffset: 1, row: 'lower' },
  { code: 'KeyX', label: 'X', semitoneOffset: 2, row: 'lower' },
  { code: 'KeyD', label: 'D', semitoneOffset: 3, row: 'lower' },
  { code: 'KeyC', label: 'C', semitoneOffset: 4, row: 'lower' },
  { code: 'KeyV', label: 'V', semitoneOffset: 5, row: 'lower' },
  { code: 'KeyG', label: 'G', semitoneOffset: 6, row: 'lower' },
  { code: 'KeyB', label: 'B', semitoneOffset: 7, row: 'lower' },
  { code: 'KeyH', label: 'H', semitoneOffset: 8, row: 'lower' },
  { code: 'KeyN', label: 'N', semitoneOffset: 9, row: 'lower' },
  { code: 'KeyJ', label: 'J', semitoneOffset: 10, row: 'lower' },
  { code: 'KeyM', label: 'M', semitoneOffset: 11, row: 'lower' },
  { code: 'Comma', label: ',', semitoneOffset: 12, row: 'lower' },
  { code: 'KeyL', label: 'L', semitoneOffset: 13, row: 'lower' },
  { code: 'Period', label: '.', semitoneOffset: 14, row: 'lower' },
  { code: 'Semicolon', label: ';', semitoneOffset: 15, row: 'lower' },
  { code: 'Slash', label: '/', semitoneOffset: 16, row: 'lower' },

  // Upper octave: Q–P (C+12..E+28)
  { code: 'KeyQ', label: 'Q', semitoneOffset: 12, row: 'upper' },
  { code: 'Digit2', label: '2', semitoneOffset: 13, row: 'upper' },
  { code: 'KeyW', label: 'W', semitoneOffset: 14, row: 'upper' },
  { code: 'Digit3', label: '3', semitoneOffset: 15, row: 'upper' },
  { code: 'KeyE', label: 'E', semitoneOffset: 16, row: 'upper' },
  { code: 'KeyR', label: 'R', semitoneOffset: 17, row: 'upper' },
  { code: 'Digit5', label: '5', semitoneOffset: 18, row: 'upper' },
  { code: 'KeyT', label: 'T', semitoneOffset: 19, row: 'upper' },
  { code: 'Digit6', label: '6', semitoneOffset: 20, row: 'upper' },
  { code: 'KeyY', label: 'Y', semitoneOffset: 21, row: 'upper' },
  { code: 'Digit7', label: '7', semitoneOffset: 22, row: 'upper' },
  { code: 'KeyU', label: 'U', semitoneOffset: 23, row: 'upper' },
  { code: 'KeyI', label: 'I', semitoneOffset: 24, row: 'upper' },
  { code: 'Digit9', label: '9', semitoneOffset: 25, row: 'upper' },
  { code: 'KeyO', label: 'O', semitoneOffset: 26, row: 'upper' },
  { code: 'Digit0', label: '0', semitoneOffset: 27, row: 'upper' },
  { code: 'KeyP', label: 'P', semitoneOffset: 28, row: 'upper' },
];

const CODE_TO_OFFSET = new Map(FL_STUDIO_BINDINGS.map((b) => [b.code, b.semitoneOffset]));

const KEYBOARD_KEYS = Array.from({ length: 37 }, (_, i) => {
  const midi = 41 + i; // F2..F5
  const pc = midi % 12;
  const oct = Math.floor(midi / 12) - 1;
  return {
    midi,
    label: `${NOTE_NAMES[pc]}${oct}`,
    isBlack: IS_BLACK[pc],
  };
});

type CapColor = 'red' | 'white' | 'black' | 'grey';

function KawaiFader({
  label,
  topLabel,
  bottomLabel,
  cap,
  min,
  max,
  step,
  value,
  onChange,
  showTicks = true,
  showTickNumbers = true,
  heightClass = 'h-[100px]',
  title,
}: {
  label?: string;
  topLabel?: string;
  bottomLabel?: string;
  cap: CapColor;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  showTicks?: boolean;
  showTickNumbers?: boolean;
  heightClass?: string;
  title?: string;
}) {
  const capClass =
    cap === 'red'
      ? 'kawai-fader-red'
      : cap === 'white'
      ? 'kawai-fader-white'
      : cap === 'black'
      ? 'kawai-fader-black'
      : 'kawai-fader-grey';

  return (
    <div className="flex flex-col items-center select-none shrink-0" title={title}>
      <span className="font-mono text-[9.5px] leading-none text-[#E6EBF1] h-[12px] tracking-tight whitespace-nowrap">
        {topLabel ?? ''}
      </span>
      <div className="relative flex items-center justify-center px-2">
        {showTicks && (
          <div
            className={`pointer-events-none absolute inset-y-[7px] left-[2px] flex flex-col justify-between ${
              showTickNumbers ? 'right-[-10px]' : 'right-[2px]'
            }`}
          >
            {[10, 8, 6, 4, 2, 0].map((tick) => (
              <div key={tick} className="flex items-center justify-between w-full">
                <span className="w-[10px] h-[1.2px] bg-[#E3E8EE]/75" />
                {showTickNumbers ? (
                  <span className="flex items-center gap-[3px]">
                    <span className="w-[10px] h-[1.2px] bg-[#E3E8EE]/75" />
                    <span className="text-[8px] font-mono text-[#E3E8EE]/90 leading-none w-[12px] text-left">
                      {tick}
                    </span>
                  </span>
                ) : (
                  <span className="w-[10px] h-[1.2px] bg-[#E3E8EE]/75" />
                )}
              </div>
            ))}
          </div>
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={(e) => e.currentTarget.blur()}
          onPointerCancel={(e) => e.currentTarget.blur()}
          aria-label={label ?? topLabel ?? bottomLabel ?? 'Control'}
          className={`kawai-fader ${capClass} ${heightClass} relative z-10`}
        />
      </div>
      <span className="font-mono text-[9px] leading-none text-[#D4DBE4] h-[11px] mt-[3px] whitespace-nowrap">
        {bottomLabel ?? ''}
      </span>
      {label && (
        <span className="font-sans text-[9.5px] font-semibold tracking-[0.07em] text-[#F1F4F8] mt-1 whitespace-nowrap">
          {label}
        </span>
      )}
    </div>
  );
}

function SlideSwitch<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  topLabel,
  bottomLabel,
}: {
  options: { id: T; label: React.ReactNode; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
  topLabel?: string;
  bottomLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 select-none shrink-0" role="radiogroup" aria-label={ariaLabel}>
      {topLabel && <span className="text-[8.5px] font-mono font-medium text-[#EFF3F7] leading-none whitespace-nowrap">{topLabel}</span>}
      <div className="flex items-center gap-1.5">
        <div className="flex flex-col justify-between py-0.5 text-[8.5px] font-mono text-[#E6EBF1] text-right min-w-[20px]">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.title}
              onClick={() => onChange(opt.id)}
              className={`leading-[15px] cursor-pointer transition-colors ${
                value === opt.id ? 'text-[#46B2E8] font-semibold' : 'text-[#CDD4DE] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="w-[14px] bg-[#090B0E] border border-[#5D6672] rounded-[2px] p-[2px] flex flex-col gap-[2px] shadow-inner">
          {options.map((opt) => {
            const active = value === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                title={opt.title}
                onClick={() => onChange(opt.id)}
                className={`h-[14px] w-full rounded-[1px] cursor-pointer transition-colors ${
                  active
                    ? 'bg-gradient-to-b from-[#454B54] via-[#1F2329] to-[#0D0F12] border border-[#7E8794] shadow-sm'
                    : 'bg-transparent hover:bg-white/10'
                }`}
              />
            );
          })}
        </div>
      </div>
      {bottomLabel && <span className="text-[8.5px] font-mono font-medium text-[#EFF3F7] leading-none whitespace-nowrap">{bottomLabel}</span>}
    </div>
  );
}

function RangeKnob({ value, onChange }: { value: VcoFootage; onChange: (v: VcoFootage) => void }) {
  const idx = FOOTAGES.indexOf(value);
  const angles = [-130, -88, -44, 0, 44, 88, 130];
  const angle = angles[idx] ?? 0;

  // Drag up/right to turn clockwise, down/left to turn back; one detent every 18 px.
  const drag = useRef<{ x: number; y: number; idx: number } | null>(null);
  const select = (i: number) => {
    const next = FOOTAGES[Math.max(0, Math.min(FOOTAGES.length - 1, i))];
    if (next !== value) onChange(next);
  };
  const endDrag = () => {
    drag.current = null;
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div className="relative w-[98px] h-[88px] flex items-center justify-center">
        {FOOTAGES.map((ft, i) => {
          const rad = ((angles[i] - 90) * Math.PI) / 180;
          const r = 42;
          const x = 49 + r * Math.cos(rad);
          const y = 46 + r * Math.sin(rad);
          const active = ft === value;
          return (
            <button
              key={ft}
              type="button"
              onClick={() => onChange(ft)}
              style={{ left: x, top: y }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 text-[9px] font-mono leading-none cursor-pointer transition-colors ${
                active ? 'text-[#46B2E8] font-bold' : 'text-[#E3E8EE] hover:text-white'
              }`}
            >
              {ft === 'LOW' ? 'LOW' : ft}
            </button>
          );
        })}

        <button
          type="button"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, idx };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d) select(d.idx + Math.round((e.clientX - d.x + d.y - e.clientY) / 18));
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowRight') select(idx + 1);
            else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') select(idx - 1);
            else return;
            e.preventDefault();
          }}
          aria-label={`RANGE: ${value}`}
          title="Arrastrar para girar (RANGE) · doble clic: 8′"
          className="relative w-[54px] h-[54px] rounded-full cursor-grab active:cursor-grabbing touch-none shadow-[0_6px_14px_rgba(0,0,0,0.88)] border border-[#505762]"
          style={{
            background: 'radial-gradient(circle at 32% 28%, #424852 0%, #1B1E23 54%, #0C0E11 100%)',
            transform: `rotate(${angle}deg)`,
            transition: 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <span className="absolute top-[5px] left-1/2 -translate-x-1/2 w-[3px] h-[14px] bg-[#F1F4F8] rounded-full" />
        </button>
      </div>
      <span className="font-sans text-[9.5px] font-semibold tracking-[0.07em] text-[#F1F4F8]">RANGE</span>
    </div>
  );
}

function WaveIcon({ kind }: { kind: 'saw' | 'sq' | 'tri' | 'ad' | 'adr' | 'ar' }) {
  if (kind === 'saw') {
    return (
      <svg viewBox="0 0 18 10" className="w-[16px] h-[9px]" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M1 8 L9 2 L9 8 L17 2" />
      </svg>
    );
  }
  if (kind === 'sq') {
    return (
      <svg viewBox="0 0 18 10" className="w-[16px] h-[9px]" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M1 8 L1 2 L9 2 L9 8 L17 8 L17 2" />
      </svg>
    );
  }
  if (kind === 'tri') {
    return (
      <svg viewBox="0 0 18 10" className="w-[16px] h-[9px]" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M1 8 L5 2 L13 8 L17 2" />
      </svg>
    );
  }
  // Envelope shapes: AD (cut on release), ADR (falls at DECAY rate), AR (holds while pressed).
  const path = kind === 'ad' ? 'M1 8 L5 2 L11 6 L11 8 L19 8' : kind === 'adr' ? 'M1 8 L6 2 Q9 8 19 8' : 'M1 8 L5 2 L14 2 L19 8';
  return (
    <svg viewBox="0 0 20 10" className="w-[17px] h-[9px]" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d={path} />
    </svg>
  );
}

interface RouteBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  trackCy: number;
  radioTopCy: number;
  radioMidCy: number;
}

/**
 * Exact silkscreen signal-routing overlay for the Synthesizer-100F faceplate.
 * Measures actual module borders, switch tracks, and fader slots so every white line
 * and directional arrowhead kisses the real control boundaries at any scale.
 */
function PanelRoutingOverlay({
  containerRef,
  layoutKey,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
  layoutKey: string;
}) {
  const [geom, setGeom] = useState<{ w: number; h: number; paths: string[]; dots: [number, number][] } | null>(null);

  useEffect(() => {
    const measure = () => {
      const root = containerRef.current;
      if (!root) return;
      const cr = root.getBoundingClientRect();
      const natW = root.offsetWidth;
      const natH = root.offsetHeight;
      if (cr.width <= 0 || cr.height <= 0 || natW <= 0 || natH <= 0) return;
      const sx = cr.width / natW;
      const sy = cr.height / natH;

      const boxOf = (sel: string, isFader = false): RouteBox | null => {
        const el = root.querySelector(`[data-route="${sel}"]`) as HTMLElement | null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        let left = (r.left - cr.left) / sx;
        let top = (r.top - cr.top) / sy;
        let right = (r.right - cr.left) / sx;
        let bottom = (r.bottom - cr.top) / sy;
        let cx = (left + right) / 2;
        const cy = (top + bottom) / 2;
        let trackCy = cy;
        let radioTopCy = cy;
        let radioMidCy = cy;

        if (isFader) {
          const rng = el.querySelector('input[type="range"]') as HTMLElement | null;
          if (rng) {
            const rr = rng.getBoundingClientRect();
            cx = ((rr.left + rr.right) / 2 - cr.left) / sx;
            top = (rr.top - cr.top) / sy;
          }
        } else {
          const radios = Array.from(el.querySelectorAll('[role="radio"]')) as HTMLElement[];
          if (radios.length > 0) {
            const first = radios[0].getBoundingClientRect();
            const last = radios[radios.length - 1].getBoundingClientRect();
            trackCy = (((first.top + last.bottom) / 2) - cr.top) / sy;
            if (radios.length >= 2) {
              const r0cy = (first.top + first.bottom) / 2;
              const r1 = radios[1].getBoundingClientRect();
              const r1cy = (r1.top + r1.bottom) / 2;
              radioTopCy = (((r0cy + r1cy) / 2) - cr.top) / sy;
              radioMidCy = ((r1cy) - cr.top) / sy;
            }
          }
        }
        return { left, top, right, bottom, cx, cy, trackCy, radioTopCy, radioMidCy };
      };

      const env1 = boxOf('env1-box');
      const trig = boxOf('trig-sw');
      const env2 = boxOf('env2-box');
      const vco = boxOf('vco-box');
      const wave = boxOf('vco-wave-sw');
      const src = boxOf('source-sw');
      const vcf = boxOf('vcf-box');
      const vca = boxOf('vca-box');
      const hpf = boxOf('hpf-box');
      const lfo = boxOf('lfo-box');
      const vcoDelay = boxOf('vco-mod-delay', true);
      const vcoLfo = boxOf('vco-mod-lfo', true);
      const vcoEnv = boxOf('vco-mod-env', true);
      const vcoEnvSw = boxOf('vco-env-sw');
      const vcfModSw = boxOf('vcf-mod-sw');
      const vcfExp = boxOf('vcf-mod-exp', true);
      const vcfLfo = boxOf('vcf-mod-lfo', true);
      const vcfEnv1 = boxOf('vcf-mod-env1', true);
      const vcaModSw = boxOf('vca-mod-sw');
      const brandBar = boxOf('brand-bar');

      if (
        !env1 || !trig || !env2 || !vco || !wave || !src || !vcf || !vca || !hpf ||
        !lfo || !vcoDelay || !vcoLfo || !vcoEnv || !vcoEnvSw ||
        !vcfModSw || !vcfExp || !vcfLfo || !vcfEnv1 || !vcaModSw
      ) {
        return;
      }

      const paths: string[] = [];
      const dots: [number, number][] = [];

      // 1. Trigger switch drives both ENV I (left arrow) and ENV II (right arrow)
      paths.push(`M ${trig.left - 3} ${trig.trackCy} L ${env1.right + 1.5} ${trig.trackCy}`);
      paths.push(`M ${trig.right + 3} ${trig.trackCy} L ${env2.left - 1.5} ${trig.trackCy}`);

      // 2. Main audio path: VCO -> SAW/PULSE -> AUDIO IN/NOISE -> VCF -> VCA -> HPF
      const audioY = src.trackCy;
      paths.push(`M ${vco.right} ${audioY} L ${wave.left - 2} ${audioY}`); // straight into wave switch
      paths.push(`M ${wave.right + 2} ${audioY} L ${src.left - 3} ${audioY}`); // arrow into source switch
      paths.push(`M ${src.right + 3} ${audioY} L ${vcf.left - 1.5} ${audioY}`); // arrow into VCF
      paths.push(`M ${vcf.right} ${audioY} L ${vca.left - 1.5} ${audioY}`); // arrow into VCA
      paths.push(`M ${vca.right} ${audioY} L ${hpf.left - 1.5} ${audioY}`); // arrow into HPF

      // 3. VCO wave tap (between SAW/PULSE and AUDIO IN/NOISE) -> down -> right -> EXP.P CV switch
      const tapX = (wave.right + src.left) / 2;
      const tapEntryY = vcfModSw.radioTopCy;
      dots.push([tapX, audioY]);
      paths.push(`M ${tapX} ${audioY} L ${tapX} ${tapEntryY} L ${vcfModSw.left - 3} ${tapEntryY}`);

      // 4. VCO mod sliders collector -> UP arrow into bottom of VCO box
      const vcoColY = vco.bottom + Math.min(28, (Math.min(vcoDelay.top, vcoLfo.top, vcoEnv.top) - vco.bottom) * 0.48);
      paths.push(`M ${vcoDelay.cx} ${vcoDelay.top - 2} L ${vcoDelay.cx} ${vcoColY} L ${vcoEnv.cx} ${vcoColY} L ${vcoEnv.cx} ${vcoEnv.top - 2}`);
      paths.push(`M ${vcoLfo.cx} ${vcoLfo.top - 2} L ${vcoLfo.cx} ${vcoColY}`);
      paths.push(`M ${vcoLfo.cx} ${vcoColY} L ${vcoLfo.cx} ${vco.bottom + 1.5}`);

      // 5. VCF mod sliders collector -> UP arrow into bottom of VCF box
      const vcfColY = vcf.bottom + Math.min(28, (Math.min(vcfExp.top, vcfLfo.top, vcfEnv1.top) - vcf.bottom) * 0.48);
      paths.push(`M ${vcfExp.cx} ${vcfExp.top - 2} L ${vcfExp.cx} ${vcfColY} L ${vcfEnv1.cx} ${vcfColY} L ${vcfEnv1.cx} ${vcfEnv1.top - 2}`);
      paths.push(`M ${vcfLfo.cx} ${vcfLfo.top - 2} L ${vcfLfo.cx} ${vcfColY}`);
      paths.push(`M ${vcfLfo.cx} ${vcfColY} L ${vcfLfo.cx} ${vcf.bottom + 1.5}`);

      // 6. VCA mod switch (KYBD / ENV II) -> UP arrow into bottom of VCA box
      paths.push(`M ${vcaModSw.cx} ${vcaModSw.top - 3} L ${vcaModSw.cx} ${vca.bottom + 1.5}`);

      // Compute clean non-overlapping bottom horizontal lanes above the blue branding stripe
      const maxModBottom = Math.max(
        vcoDelay.bottom,
        vcoLfo.bottom,
        vcoEnv.bottom,
        vcoEnvSw.bottom,
        vcfModSw.bottom,
        vcfExp.bottom,
        vcfLfo.bottom
      );
      const barLimit = brandBar ? brandBar.top - 7 : natH - 46;
      const lfoBusY = Math.min(barLimit, maxModBottom + 20);
      const envRetY = Math.min(lfoBusY - 9, Math.max(vcoEnv.bottom, vcoEnvSw.bottom) + 8);
      const expRetY = Math.min(lfoBusY - 9, Math.max(vcfExp.bottom, vcfModSw.bottom) + 8);

      // 7. VCO ENV selector switch (ENV I / ENV II) -> down -> left -> UP arrow into ENV slider
      paths.push(`M ${vcoEnvSw.cx} ${vcoEnvSw.bottom + 2} L ${vcoEnvSw.cx} ${envRetY} L ${vcoEnv.cx} ${envRetY} L ${vcoEnv.cx} ${vcoEnv.bottom + 2.5}`);

      // 8. VCF EXP.P CV switch -> down -> right -> UP arrow into EXP./VCO slider
      paths.push(`M ${vcfModSw.cx} ${vcfModSw.bottom + 2} L ${vcfModSw.cx} ${expRetY} L ${vcfExp.cx} ${expRetY} L ${vcfExp.cx} ${vcfExp.bottom + 2.5}`);

      // 9. LFO bottom horizontal modulation bus -> UP arrows into DELAY VIB., VCO LFO, and VCF LFO
      const lfoOutY = lfo.trackCy;
      const lfoDropX = lfo.right + Math.max(7, (vcoDelay.cx - lfo.right) * 0.34);
      paths.push(`M ${lfo.right} ${lfoOutY} L ${lfoDropX} ${lfoOutY} L ${lfoDropX} ${lfoBusY} L ${vcfLfo.cx} ${lfoBusY}`);
      dots.push([vcoDelay.cx, lfoBusY], [vcoLfo.cx, lfoBusY]);
      paths.push(`M ${vcoDelay.cx} ${lfoBusY} L ${vcoDelay.cx} ${vcoDelay.bottom + 2.5}`);
      paths.push(`M ${vcoLfo.cx} ${lfoBusY} L ${vcoLfo.cx} ${vcoLfo.bottom + 2.5}`);
      paths.push(`M ${vcfLfo.cx} ${lfoBusY} L ${vcfLfo.cx} ${vcfLfo.bottom + 2.5}`);

      setGeom({ w: natW, h: natH, paths, dots });
    };

    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [containerRef, layoutKey]);

  if (!geom) return null;

  // Arrowhead placed only on segments that terminate at a destination control/module
  const ARROW_INDICES = new Set([0, 1, 3, 4, 5, 6, 7, 10, 13, 14, 15, 16, 18, 19, 20]);

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${geom.w} ${geom.h}`}
      className="pointer-events-none absolute inset-0 w-full h-full z-[1]"
      fill="none"
    >
      <defs>
        <marker
          id="k100f-arrow"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="5.8"
          markerHeight="5.8"
          orient="auto"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#F0F4F8" />
        </marker>
      </defs>
      {geom.paths.map((d, i) => (
        <path
          key={i}
          d={d}
          stroke="#E8ECF2"
          strokeOpacity={0.92}
          strokeWidth={1.55}
          strokeLinejoin="miter"
          strokeLinecap="square"
          markerEnd={ARROW_INDICES.has(i) ? 'url(#k100f-arrow)' : undefined}
        />
      ))}
      {geom.dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2.3} fill="#F0F4F8" />
      ))}
    </svg>
  );
}

export function SynthView() {
  const engineRef = useRef<Kawai100FEngine | null>(null);
  const midiManagerRef = useRef<WebMidiManager | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const faceplateRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  // Zero-stale-closure refs for ultra-low-latency source-tagged keyboard, pointer, and MIDI handlers
  const activeSourcesRef = useRef<Map<string, number>>(new Map()); // sourceId (kbd:*, ptr:*, midi:*) -> midi
  const baseOctaveRef = useRef(3);
  const midiMapRef = useRef<MidiCcMap>({});
  const midiLearnModeRef = useRef(false);
  const learningParamRef = useRef<keyof KawaiSynthParams | null>(null);

  const [audioOn, setAudioOn] = useState(false);
  const [params, setParams] = useState<KawaiSynthParams>(DEFAULT_SYNTH_PARAMS);
  const [activeNotes, setActiveNotes] = useState<number[]>([]);
  const [baseOctave, setBaseOctave] = useState(3);
  const [scopeMode, setScopeMode] = useState<'wave' | 'fft'>('wave');
  const [activePresetId, setActivePresetId] = useState<string>('bass-100f');
  const [userPresets, setUserPresets] = useState<BankPreset[]>(() => loadUserPresets());
  const [showPresetBank, setShowPresetBank] = useState(false);
  const [focusSaveInBank, setFocusSaveInBank] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [showRefs, setShowRefs] = useState(false);
  const [scale, setScale] = useState(1);

  // Web MIDI + MIDI Learn state
  const [midiMap, setMidiMap] = useState<MidiCcMap>(() => loadMidiCcMap());
  const [midiDevices, setMidiDevices] = useState<string[]>([]);
  const [midiStatus, setMidiStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [midiError, setMidiError] = useState<string | null>(null);
  const [midiLearnMode, setMidiLearnMode] = useState(false);
  const [learningParam, setLearningParam] = useState<keyof KawaiSynthParams | null>(null);
  const [lastMidiCc, setLastMidiCc] = useState<{ cc: number; val: number } | null>(null);
  const [showMidiModal, setShowMidiModal] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [pedalSlots, setPedalSlots] = useState<PedalSlotState[]>(() => loadPedalSlots());
  const [rv4State, setRv4State] = useState<Rv4State>(() => loadRv4State());

  useEffect(() => {
    baseOctaveRef.current = baseOctave;
  }, [baseOctave]);

  useEffect(() => {
    midiMapRef.current = midiMap;
  }, [midiMap]);

  useEffect(() => {
    midiLearnModeRef.current = midiLearnMode;
  }, [midiLearnMode]);

  useEffect(() => {
    learningParamRef.current = learningParam;
  }, [learningParam]);

  const syncActiveNotes = useCallback(() => {
    setActiveNotes(Array.from(new Set(activeSourcesRef.current.values())));
  }, []);

  const ensureAudio = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.init();
    engine.setPower(true);
    setAudioOn(true);
    setLatencyMs(engine.getCurrentLatencyMs());
  }, []);

  // Synchronous lowest-latency note trigger tracked by unique sourceId
  const triggerNoteOn = useCallback((sourceId: string, midi: number) => {
    const clamped = Math.max(24, Math.min(96, midi));
    activeSourcesRef.current.set(sourceId, clamped);
    syncActiveNotes();

    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isAudioReady()) {
      engine.setPower(true);
      setAudioOn((prev) => (prev ? prev : true));
      engine.noteOn(clamped, sourceId);
    } else {
      engine.init().then(() => {
        engine.setPower(true);
        setAudioOn(true);
        setLatencyMs(engine.getCurrentLatencyMs());
        // Only trigger if this exact source is still held when audio finishes warming up
        if (activeSourcesRef.current.get(sourceId) === clamped) {
          engine.noteOn(clamped, sourceId);
        }
      });
    }
  }, [syncActiveNotes]);

  const triggerNoteOff = useCallback((sourceId: string) => {
    const had = activeSourcesRef.current.delete(sourceId);
    if (had) {
      syncActiveNotes();
    }
    engineRef.current?.noteOff(sourceId);
  }, [syncActiveNotes]);

  const releaseByPrefix = useCallback((prefix: string) => {
    let changed = false;
    for (const key of Array.from(activeSourcesRef.current.keys())) {
      if (key.startsWith(prefix)) {
        activeSourcesRef.current.delete(key);
        engineRef.current?.noteOff(key);
        changed = true;
      }
    }
    if (changed) {
      syncActiveNotes();
    }
  }, [syncActiveNotes]);

  const panicAllNotesOff = useCallback(() => {
    activeSourcesRef.current.clear();
    syncActiveNotes();
    engineRef.current?.allNotesOff();
  }, [syncActiveNotes]);

  // Uniform scale filling maximum available space with ZERO clipping & minimal outer margin
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const sx = rect.width / CHASSIS_NATURAL_W;
      const sy = rect.height / CHASSIS_NATURAL_H;
      setScale(Math.max(0.28, Math.min(sx, sy)));
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener('resize', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, []);

  // Audio engine lifecycle + pre-warm on first gesture for minimum first-note latency
  useEffect(() => {
    const engine = new Kawai100FEngine();
    engineRef.current = engine;

    const warmUp = () => {
      if (!engine.isAudioReady()) {
        engine.init().then(() => {
          setAudioOn(true);
          setLatencyMs(engine.getCurrentLatencyMs());
        }).catch(() => {});
      }
    };
    window.addEventListener('pointerdown', warmUp, { once: true, passive: true });
    window.addEventListener('keydown', warmUp, { once: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', warmUp);
      window.removeEventListener('keydown', warmUp);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      engine.dispose();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.applyParams(params);
  }, [params]);

  const savePedalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRv4TimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPedalRef = useRef(pedalSlots);
  const latestRv4Ref = useRef(rv4State);
  const skipNextPedalPushRef = useRef(false);
  const skipNextRv4PushRef = useRef(false);

  useEffect(() => {
    latestPedalRef.current = pedalSlots;
    if (skipNextPedalPushRef.current) {
      skipNextPedalPushRef.current = false;
    } else {
      engineRef.current?.setPedalSlots(pedalSlots, true);
    }
    if (savePedalTimerRef.current !== null) clearTimeout(savePedalTimerRef.current);
    savePedalTimerRef.current = setTimeout(() => {
      savePedalTimerRef.current = null;
      savePedalSlots(latestPedalRef.current);
    }, 350);
  }, [pedalSlots]);

  useEffect(() => {
    latestRv4Ref.current = rv4State;
    if (skipNextRv4PushRef.current) {
      skipNextRv4PushRef.current = false;
    } else {
      engineRef.current?.setRv4State(rv4State, true);
    }
    if (saveRv4TimerRef.current !== null) clearTimeout(saveRv4TimerRef.current);
    saveRv4TimerRef.current = setTimeout(() => {
      saveRv4TimerRef.current = null;
      saveRv4State(latestRv4Ref.current);
    }, 350);
  }, [rv4State]);

  useEffect(() => {
    return () => {
      if (savePedalTimerRef.current !== null) {
        clearTimeout(savePedalTimerRef.current);
        savePedalSlots(latestPedalRef.current);
      }
      if (saveRv4TimerRef.current !== null) {
        clearTimeout(saveRv4TimerRef.current);
        saveRv4State(latestRv4Ref.current);
      }
    };
  }, []);

  const handlePedalLiveChange = useCallback((next: PedalSlotState[], commit: boolean) => {
    engineRef.current?.setPedalSlots(next, commit);
    if (commit) skipNextPedalPushRef.current = true;
  }, []);

  const handleRv4LiveChange = useCallback((next: Rv4State, commit: boolean) => {
    engineRef.current?.setRv4State(next, commit);
    if (commit) skipNextRv4PushRef.current = true;
  }, []);

  // Web MIDI lifecycle with live MIDI Learn binding & CC-to-parameter dispatch
  const connectMidi = useCallback(async () => {
    const mgr = midiManagerRef.current;
    if (!mgr) return;
    const res = await mgr.connect();
    setMidiDevices(res.devices);
    if (res.ok) {
      setMidiStatus('ok');
      setMidiError(null);
    } else {
      setMidiStatus('error');
      setMidiError(res.error ?? 'No se pudo inicializar MIDI.');
    }
  }, []);

  useEffect(() => {
    const mgr = new WebMidiManager({
      onNoteOn: (midi, _vel, ch) => triggerNoteOn(`midi:${ch}:${midi}`, midi),
      onNoteOff: (midi, ch) => triggerNoteOff(`midi:${ch}:${midi}`),
      onAllNotesOff: () => panicAllNotesOff(),
      onPitchBend: (bipolar) => engineRef.current?.setPitchBend(bipolar),
      onDevicesChange: (devices) => setMidiDevices(devices),
      onCc: (ccNumber, ccValue) => {
        setLastMidiCc({ cc: ccNumber, val: ccValue });

        const targetKey = learningParamRef.current;
        if (targetKey) {
          setMidiMap((prev) => {
            const next: MidiCcMap = { ...prev };
            // Make CC assignment exclusive so one knob won't unexpectedly move two controls
            for (const k of Object.keys(next) as (keyof KawaiSynthParams)[]) {
              if (next[k] === ccNumber && k !== targetKey) {
                delete next[k];
              }
            }
            next[targetKey] = ccNumber;
            saveMidiCcMap(next);
            return next;
          });
          setLearningParam(null);
          return;
        }

        const currentMap = midiMapRef.current;
        const matchedKeys = (Object.keys(currentMap) as (keyof KawaiSynthParams)[]).filter(
          (k) => currentMap[k] === ccNumber
        );
        if (matchedKeys.length === 0) return;

        setParams((prev) => {
          const next = { ...prev } as Record<string, KawaiSynthParams[keyof KawaiSynthParams]>;
          for (const key of matchedKeys) {
            const desc = MIDI_CONTROLLABLE_PARAMS.find((p) => p.key === key);
            if (!desc) continue;
            next[key] = mapCcToParamValue(desc, ccValue);
          }
          return next as unknown as KawaiSynthParams;
        });
      },
    });
    midiManagerRef.current = mgr;
    if (mgr.isSupported()) {
      connectMidi();
    } else {
      setMidiStatus('error');
      setMidiError('Tu navegador no soporta Web MIDI (probá Chrome o Edge).');
    }
    return () => {
      mgr.dispose();
      midiManagerRef.current = null;
    };
  }, [connectMidi, panicAllNotesOff, triggerNoteOff, triggerNoteOn]);

  // FL Studio computer keyboard listener + comprehensive stuck-note safety handlers
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // OS shortcuts (Cmd/Ctrl/Alt) frequently swallow keyup events — release held keyboard notes immediately
      if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') {
        releaseByPrefix('kbd:');
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextField =
        target !== null &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'));
      if (isTextField) return;

      if (e.key === 'Escape') {
        if (learningParamRef.current) {
          setLearningParam(null);
        } else {
          panicAllNotesOff();
        }
        return;
      }

      if (e.key === '[') {
        setBaseOctave((o) => Math.max(1, o - 1));
        return;
      }
      if (e.key === ']') {
        setBaseOctave((o) => Math.min(4, o + 1));
        return;
      }

      if (e.repeat) return;

      const offset = CODE_TO_OFFSET.get(e.code);
      if (offset !== undefined) {
        e.preventDefault();
        const midi = (baseOctaveRef.current + 1) * 12 + offset;
        triggerNoteOn(`kbd:${e.code}`, midi);
      }
    };

    const up = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') {
        releaseByPrefix('kbd:');
        return;
      }
      triggerNoteOff(`kbd:${e.code}`);
    };

    const onWindowPointerUpOrCancel = (e: PointerEvent) => {
      triggerNoteOff(`ptr:${e.pointerId}`);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      // If mouse button is no longer down, clear any orphaned mouse pointer notes
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        releaseByPrefix('ptr:');
      }
    };

    const onWindowContextMenu = () => {
      releaseByPrefix('ptr:');
    };

    const onVisibilityOrBlur = () => {
      if (document.hidden || !document.hasFocus()) {
        panicAllNotesOff();
      }
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerup', onWindowPointerUpOrCancel);
    window.addEventListener('pointercancel', onWindowPointerUpOrCancel);
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('contextmenu', onWindowContextMenu);
    window.addEventListener('blur', panicAllNotesOff);
    window.addEventListener('pagehide', panicAllNotesOff);
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerup', onWindowPointerUpOrCancel);
      window.removeEventListener('pointercancel', onWindowPointerUpOrCancel);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('contextmenu', onWindowContextMenu);
      window.removeEventListener('blur', panicAllNotesOff);
      window.removeEventListener('pagehide', panicAllNotesOff);
      document.removeEventListener('visibilitychange', onVisibilityOrBlur);
    };
  }, [panicAllNotesOff, releaseByPrefix, triggerNoteOff, triggerNoteOn]);

  // Live oscilloscope (fully idle when off/hidden/silent — zero wasted rAF or canvas redraws)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const timeData = new Uint8Array(1024);
    const freqData = new Uint8Array(512);
    let silentFrames = 0;
    let sleepTimer: number | null = null;
    let cancelled = false;

    const drawBaseline = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.fillStyle = '#090C10';
      ctx2d.fillRect(0, 0, w, h);
      ctx2d.strokeStyle = '#19212B';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();
    };

    if (!audioOn) {
      drawBaseline();
      return;
    }

    const scheduleProbe = () => {
      if (cancelled || sleepTimer !== null) return;
      sleepTimer = window.setTimeout(() => {
        sleepTimer = null;
        if (cancelled) return;
        if (document.hidden) {
          scheduleProbe();
          return;
        }
        const analyser = engineRef.current?.getAnalyser();
        if (!analyser) {
          scheduleProbe();
          return;
        }
        analyser.getByteTimeDomainData(timeData);
        let maxDev = 0;
        for (let i = 0; i < timeData.length; i += 8) {
          const d = Math.abs(timeData[i] - 128);
          if (d > maxDev) maxDev = d;
        }
        if (maxDev > 1) {
          silentFrames = 0;
          rafRef.current = requestAnimationFrame(draw);
        } else {
          scheduleProbe();
        }
      }, 180);
    };

    // 30 fps is plenty for a small scope and halves its main-thread cost.
    let lastDraw = 0;
    const draw = (now: number) => {
      if (cancelled) return;
      if (document.hidden) {
        scheduleProbe();
        return;
      }
      if (now - lastDraw < 30) {
        rafRef.current = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;

      const analyser = engineRef.current?.getAnalyser();
      if (!analyser) {
        drawBaseline();
        scheduleProbe();
        return;
      }

      analyser.getByteTimeDomainData(timeData);
      let maxDev = 0;
      for (let i = 0; i < timeData.length; i += 4) {
        const d = Math.abs(timeData[i] - 128);
        if (d > maxDev) maxDev = d;
      }

      if (maxDev <= 1) {
        silentFrames++;
        if (silentFrames >= 10) {
          drawBaseline();
          scheduleProbe();
          return;
        }
      } else {
        silentFrames = 0;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx2d.fillStyle = '#090C10';
      ctx2d.fillRect(0, 0, w, h);

      ctx2d.strokeStyle = '#19212B';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(0, h / 2);
      ctx2d.lineTo(w, h / 2);
      ctx2d.stroke();

      const stroke = params.topologyMode === 'mod470' ? '#34D399' : '#46B2E8';
      ctx2d.strokeStyle = stroke;
      ctx2d.lineWidth = 1.8;
      if (scopeMode === 'wave') {
        ctx2d.beginPath();
        const slice = w / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const v = timeData[i] / 128.0;
          const y = (v * h) / 2;
          if (i === 0) ctx2d.moveTo(0, y);
          else ctx2d.lineTo(i * slice, y);
        }
        ctx2d.stroke();
      } else {
        analyser.getByteFrequencyData(freqData);
        const barW = w / 56;
        ctx2d.fillStyle = stroke;
        for (let i = 0; i < 56; i++) {
          const idx = Math.floor(Math.pow(i / 56, 1.8) * (freqData.length - 1));
          const bh = (freqData[idx] / 255) * (h - 2);
          ctx2d.fillRect(i * barW, h - bh, Math.max(2, barW - 1), bh);
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    drawBaseline();
    scheduleProbe();
    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (sleepTimer !== null) window.clearTimeout(sleepTimer);
    };
  }, [audioOn, scopeMode, params.topologyMode]);

  const togglePower = async () => {
    if (!audioOn) {
      await ensureAudio();
    } else {
      panicAllNotesOff();
      engineRef.current?.setPower(false);
      setAudioOn(false);
    }
  };

  const updateParam = <K extends keyof KawaiSynthParams>(key: K, val: KawaiSynthParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: val }));
  };

  const applyPreset = async (preset: SynthPreset) => {
    setActivePresetId(preset.id);
    setParams((prev) => ({ ...prev, ...preset.params }));
    await ensureAudio();
  };

  const handleCreateUserPreset = (name: string, description: string) => {
    const created = createUserPreset(name, params, description);
    setUserPresets((prev) => {
      const next = [created, ...prev];
      saveUserPresets(next);
      return next;
    });
    setActivePresetId(created.id);
  };

  const handleOverwriteUserPreset = (id: string) => {
    setUserPresets((prev) => {
      const next = updateUserPresetParams(prev, id, params);
      saveUserPresets(next);
      return next;
    });
  };

  const handleRenameUserPreset = (id: string, name: string, description: string) => {
    setUserPresets((prev) => {
      const next = renameUserPreset(prev, id, name, description);
      saveUserPresets(next);
      return next;
    });
  };

  const handleDeleteUserPreset = (id: string) => {
    setUserPresets((prev) => {
      const next = deleteUserPreset(prev, id);
      saveUserPresets(next);
      return next;
    });
    if (activePresetId === id) {
      setActivePresetId('bass-100f');
    }
  };

  const openPresetBank = (focusSave: boolean) => {
    setFocusSaveInBank(focusSave);
    setShowPresetBank(true);
  };

  const handleMicToggle = async () => {
    await ensureAudio();
    const ok = await engineRef.current?.enableMicInput();
    if (ok) {
      setMicActive(true);
      updateParam('source', 'AUDIO_IN');
    }
  };

  const handleKeyPointerDown = (e: React.PointerEvent, midi: number) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();
    triggerNoteOn(`ptr:${e.pointerId}`, midi);
  };

  const handleKeyPointerUp = (e: React.PointerEvent, _midi: number) => {
    e.stopPropagation();
    triggerNoteOff(`ptr:${e.pointerId}`);
  };

  const handleKeyPointerLeave = (e: React.PointerEvent, midi: number) => {
    const srcId = `ptr:${e.pointerId}`;
    if (activeSourcesRef.current.get(srcId) === midi) {
      triggerNoteOff(srcId);
    }
  };

  const clearMidiBinding = (key: keyof KawaiSynthParams) => {
    setMidiMap((prev) => {
      const next = { ...prev };
      delete next[key];
      saveMidiCcMap(next);
      return next;
    });
  };

  const resetMidiBindings = () => {
    const next = { ...DEFAULT_MIDI_CC_MAP };
    setMidiMap(next);
    saveMidiCcMap(next);
    setLearningParam(null);
  };

  // Wrapper enabling instant click-to-assign MIDI Learn on any faceplate control without altering grid geometry
  const learnSlot = (paramKey: keyof KawaiSynthParams, children: React.ReactNode) => {
    // Double-click anywhere on a control puts it back to its default value.
    if (!midiLearnMode) {
      return (
        <div className="contents" onDoubleClick={() => updateParam(paramKey, DEFAULT_SYNTH_PARAMS[paramKey])}>
          {children}
        </div>
      );
    }
    const isLearning = learningParam === paramKey;
    const cc = midiMap[paramKey];
    const desc = MIDI_CONTROLLABLE_PARAMS.find((p) => p.key === paramKey);
    return (
      <div
        className={`relative rounded-[3px] transition-all ${
          isLearning
            ? 'ring-2 ring-[#F59E0B] bg-[#F59E0B]/15'
            : cc !== undefined
            ? 'ring-1 ring-[#46B2E8]/70 bg-[#46B2E8]/5'
            : 'ring-1 ring-dashed ring-[#F59E0B]/45 hover:ring-[#F59E0B]'
        }`}
      >
        {children}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setLearningParam(isLearning ? null : paramKey);
          }}
          title={
            isLearning
              ? 'Mové un knob o fader MIDI (Esc para cancelar)'
              : `Asignar MIDI CC a ${desc?.label ?? paramKey}`
          }
          className="absolute inset-0 z-30 flex items-start justify-center pt-0.5 cursor-crosshair rounded-[3px]"
        >
          <span
            className={`px-1 py-[1px] rounded text-[7.5px] font-mono font-bold leading-none shadow ${
              isLearning
                ? 'bg-[#F59E0B] text-[#0D1014]'
                : cc !== undefined
                ? 'bg-[#46B2E8] text-[#0D1014]'
                : 'bg-[#0D1014]/90 text-[#F59E0B] border border-[#F59E0B]/60'
            }`}
          >
            {isLearning ? 'MOVÉ CC' : cc !== undefined ? `CC${cc}` : '+MIDI'}
          </span>
        </button>
      </div>
    );
  };

  // Compute dynamic FL Studio key legends for the current baseOctave
  const keyLegendMap = useMemo(() => {
    const map = new Map<number, { upper?: string; lower?: string }>();
    const rootMidi = (baseOctave + 1) * 12;
    for (const b of FL_STUDIO_BINDINGS) {
      const m = rootMidi + b.semitoneOffset;
      const cur = map.get(m) ?? {};
      if (b.row === 'upper') cur.upper = b.label;
      else cur.lower = b.label;
      map.set(m, cur);
    }
    return map;
  }, [baseOctave]);

  const cutoffToNorm = (hz: number) => (Math.log10(Math.max(16, hz)) - Math.log10(16)) / (Math.log10(20000) - Math.log10(16));
  const normToCutoff = (t: number) => 16 * Math.pow(20000 / 16, Math.max(0, Math.min(1, t)));
  const hpfToNorm = (hz: number) => hpfHzToRcNorm(hz);
  const normToHpf = (t: number) => hpfRcHz(t);
  const lfoToNorm = (hz: number) => (Math.log10(Math.max(0.03, hz)) - Math.log10(0.03)) / (Math.log10(50) - Math.log10(0.03));
  const normToLfo = (t: number) => 0.03 * Math.pow(50 / 0.03, Math.max(0, Math.min(1, t)));

  const whiteKeys = KEYBOARD_KEYS.filter((k) => !k.isBlack);
  const fmtHz = (hz: number) => (hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)}k` : `${Math.round(hz)}`);
  const fmtSec = (s: number) => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(2)} s`);
  const assignedCount = Object.keys(midiMap).length;

  // Exact measured Kawai Synthesizer-100F grid (1260px silkscreen span, derived from orthographic front photo)
  const topGridCols = 'grid-cols-[188px_58px_192px_11px_202px_162px_238px_29px_83px_14px_83px]';
  const botGridCols = 'grid-cols-[87px_11px_148px_25px_167px_11px_202px_162px_238px_29px_83px_14px_83px]';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-1 overflow-hidden">
      {/* MAIN ROW: Vertical Kawai RV-4 Stereo Rack (left) + Auto-scaled Kawai 100F (right) */}
      <div className="flex-1 min-h-0 flex items-stretch gap-2 overflow-hidden">
        <KawaiRv4Rack state={rv4State} onChange={setRv4State} onLiveChange={handleRv4LiveChange} />

        {/* FULL-BLEED AUTO-SCALED KAWAI 100F HERO STAGE */}
        <div
          ref={stageRef}
          className="flex-1 min-w-0 min-h-0 flex items-center justify-center overflow-hidden"
        >
        <div
          style={{
            width: CHASSIS_NATURAL_W,
            height: CHASSIS_NATURAL_H,
            transform: `scale(${scale})`,
            transformOrigin: 'center center',
            willChange: 'transform',
            flexShrink: 0,
          }}
        >
          <div className="w-full h-full rounded-[6px] shadow-[0_26px_70px_rgba(0,0,0,0.85)] flex items-stretch overflow-hidden border border-[#24140A]">
            {/* Left Walnut End Cheek */}
            <div className="w-[26px] kawai-walnut-side shrink-0 flex flex-col justify-between py-7 items-center">
              <span className="w-3 h-3 rounded-full bg-[#1C1F24] border border-[#525861] shadow-inner opacity-65" />
              <span className="w-3 h-3 rounded-full bg-[#1C1F24] border border-[#525861] shadow-inner opacity-65" />
            </div>

            {/* Center Metal Body + 37-Key Keyboard */}
            <div className="flex-1 flex flex-col min-w-0">
              {/* UPPER CONTROL FACEPLATE (measured ratio 1352×480 ≈ 2.81:1, real = 2.78:1) */}
              <div
                ref={faceplateRef}
                className="kawai-faceplate relative px-[46px] pt-[16px] pb-[12px] flex flex-col h-[480px] shrink-0"
              >
                <PanelRoutingOverlay
                  containerRef={faceplateRef}
                  layoutKey={`${scale.toFixed(3)}-${midiLearnMode}-${params.source}-${params.vcfModSource}`}
                />
                <div className="relative z-10 h-[7px] bg-[#46B2E8] w-full rounded-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.65)] shrink-0" />

                <span className="absolute left-[18px] top-[48%] -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#15181C] border border-[#4E555E] shadow-inner z-10" />
                <span className="absolute right-[18px] top-[48%] -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#15181C] border border-[#4E555E] shadow-inner z-10" />

                {/* === TOP ROW (EXACT MEASURED 1260px SILKSCREEN GRID) === */}
                <div className={`relative z-10 grid ${topGridCols} items-stretch h-[176px] mt-[16px] shrink-0`}>
                  {/* COL 1: ENV I (188px) */}
                  <div
                    data-route="env1-box"
                    className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-2 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      ENV I
                    </div>
                    <div className="flex items-center justify-between gap-0.5 pr-1">
                      {learnSlot(
                        'env1Mode',
                        <SlideSwitch<EnvContourMode>
                          ariaLabel="Contorno ENV I"
                          value={params.env1Mode}
                          onChange={(v) => updateParam('env1Mode', v)}
                          options={[
                            { id: 'ad', label: <WaveIcon kind="ad" />, title: 'AD (corta al soltar)' },
                            { id: 'adr', label: <WaveIcon kind="adr" />, title: 'ADR (cae con DECAY)' },
                            { id: 'ar', label: <WaveIcon kind="ar" />, title: 'AR (sostiene mientras se mantiene)' },
                          ]}
                        />
                      )}
                      {learnSlot(
                        'env1Attack',
                        <KawaiFader
                          label="ATTACK"
                          topLabel="SLOW"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.004}
                          value={attackToNorm(params.env1Attack)}
                          onChange={(v) => updateParam('env1Attack', normToAttack(v))}
                          title={`ENV I Attack: ${fmtSec(params.env1Attack)} · 2 MΩ(A) [4 ms – 4.5 s]`}
                        />
                      )}
                      {learnSlot(
                        'env1Decay',
                        <KawaiFader
                          label="DECAY"
                          topLabel="LONG"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.004}
                          value={decayToNorm(params.env1Decay)}
                          onChange={(v) => updateParam('env1Decay', normToDecay(v))}
                          title={`ENV I Decay: ${fmtSec(params.env1Decay)} · 2 MΩ(A) [6 ms – 6.0 s]`}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9px] font-semibold tracking-[0.06em] text-[#E1E6ED]">
                      ENVELOPE GENERATOR
                    </div>
                  </div>

                  {/* COL 2: KYBD / LFO TRIG */}
                  <div className="flex flex-col items-center justify-center relative">
                    <div data-route="trig-sw" className="relative z-10 px-0.5 py-1">
                      {learnSlot(
                        'envTrigger',
                        <SlideSwitch<EnvTriggerMode>
                          ariaLabel="Disparo de envolventes"
                          topLabel="KYBD TRIG"
                          bottomLabel="LFO TRIG"
                          value={params.envTrigger}
                          onChange={(v) => updateParam('envTrigger', v)}
                          options={[
                            { id: 'KYBD', label: '▲' },
                            { id: 'LFO', label: '▼' },
                          ]}
                        />
                      )}
                    </div>
                  </div>

                  {/* COL 3: ENV II (192px) */}
                  <div
                    data-route="env2-box"
                    className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-2 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      ENV II
                    </div>
                    <div className="flex items-center justify-between gap-0.5 pr-1">
                      {learnSlot(
                        'env2Mode',
                        <SlideSwitch<EnvContourMode>
                          ariaLabel="Contorno ENV II"
                          value={params.env2Mode}
                          onChange={(v) => updateParam('env2Mode', v)}
                          options={[
                            { id: 'ad', label: <WaveIcon kind="ad" />, title: 'AD (corta al soltar)' },
                            { id: 'adr', label: <WaveIcon kind="adr" />, title: 'ADR (cae con DECAY)' },
                            { id: 'ar', label: <WaveIcon kind="ar" />, title: 'AR (sostiene mientras se mantiene)' },
                          ]}
                        />
                      )}
                      {learnSlot(
                        'env2Attack',
                        <KawaiFader
                          label="ATTACK"
                          topLabel="SLOW"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.004}
                          value={attackToNorm(params.env2Attack)}
                          onChange={(v) => updateParam('env2Attack', normToAttack(v))}
                          title={`ENV II Attack: ${fmtSec(params.env2Attack)} · 2 MΩ(A) [4 ms – 4.5 s]`}
                        />
                      )}
                      {learnSlot(
                        'env2Decay',
                        <KawaiFader
                          label="DECAY"
                          topLabel="LONG"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.004}
                          value={decayToNorm(params.env2Decay)}
                          onChange={(v) => updateParam('env2Decay', normToDecay(v))}
                          title={`ENV II Decay: ${fmtSec(params.env2Decay)} · 2 MΩ(A) [6 ms – 6.0 s]`}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9px] font-semibold tracking-[0.06em] text-[#E1E6ED]">
                      ENVELOPE GENERATOR
                    </div>
                  </div>

                  {/* GAP: ENV II -> VCO (11px) */}
                  <div aria-hidden="true" />

                  {/* COL 4: VCO (202px) */}
                  <div
                    data-route="vco-box"
                    className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-3 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      VCO
                    </div>
                    <div className="flex items-center justify-around gap-2">
                      {learnSlot('footage', <RangeKnob value={params.footage} onChange={(v) => updateParam('footage', v)} />)}
                      {learnSlot(
                        'tuneSemitones',
                        <KawaiFader
                          label="TUNE"
                          topLabel="HIGH"
                          bottomLabel="LOW"
                          cap="black"
                          showTicks={false}
                          heightClass="h-[92px]"
                          min={-7}
                          max={7}
                          step={0.1}
                          value={params.tuneSemitones}
                          onChange={(v) => updateParam('tuneSemitones', v)}
                          title={`VCO Tune: ${params.tuneSemitones >= 0 ? '+' : ''}${params.tuneSemitones.toFixed(1)} st · 10 kΩ(B) [0–0.67 V]`}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9px] font-semibold tracking-[0.06em] text-[#E1E6ED]">
                      VOLTAGE CONTROLLED OSC.
                    </div>
                  </div>

                  {/* COL 5: WAVEFORM + EXCLUSIVE SOURCE (162px) */}
                  <div className="flex items-center justify-around px-2 relative">
                    <div data-route="vco-wave-sw" className="relative z-10">
                      {learnSlot(
                        'vcoWave',
                        <SlideSwitch<VcoWave>
                          ariaLabel="Forma de onda VCO"
                          value={params.vcoWave}
                          onChange={(v) => updateParam('vcoWave', v)}
                          options={[
                            { id: 'saw', label: <WaveIcon kind="saw" />, title: 'Diente de sierra' },
                            { id: 'square', label: <WaveIcon kind="sq" />, title: 'Cuadrada' },
                          ]}
                        />
                      )}
                    </div>
                    <div data-route="source-sw" className="relative z-10 flex flex-col items-center">
                      {learnSlot(
                        'source',
                        <SlideSwitch<SoundSourceMode>
                          ariaLabel="Selector exclusivo de fuente"
                          topLabel="AUDIO IN"
                          bottomLabel="NOISE"
                          value={params.source}
                          onChange={(v) => updateParam('source', v)}
                          options={[
                            { id: 'AUDIO_IN', label: 'IN', title: 'Audio Input externo' },
                            { id: 'VCO', label: 'VCO', title: 'Oscilador VCO' },
                            { id: 'NOISE', label: 'NS', title: 'Generador de ruido' },
                          ]}
                        />
                      )}
                      {params.source === 'AUDIO_IN' && (
                        <button
                          type="button"
                          onClick={handleMicToggle}
                          title={micActive ? 'Micrófono activo' : 'Activar micrófono'}
                          className="absolute top-full left-1/2 -translate-x-1/2 mt-1 inline-flex items-center gap-0.5 text-[7.5px] font-mono text-[#46B2E8] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          <Mic className="w-2.5 h-2.5" />
                          {micActive ? 'MIC' : 'USAR'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* COL 6: VCF (238px) */}
                  <div
                    data-route="vcf-box"
                    className="border-[1.6px] border-[#F0F4F8] rounded-[6px] px-4 pt-1.5 pb-1.5 flex flex-col justify-between bg-white/[0.025]"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      VCF
                    </div>
                    <div className="flex items-center justify-around">
                      {learnSlot(
                        'cutoffHz',
                        <KawaiFader
                          label="CUT OFF"
                          topLabel="20kHz"
                          bottomLabel="16Hz"
                          cap="white"
                          min={0}
                          max={1}
                          step={0.004}
                          value={cutoffToNorm(params.cutoffHz)}
                          onChange={(v) => updateParam('cutoffHz', normToCutoff(v))}
                          title={`VCF Cut Off: ${fmtHz(params.cutoffHz)} Hz · 50 kΩ(B) [0–10 V]`}
                        />
                      )}
                      {learnSlot(
                        'peak',
                        <KawaiFader
                          label="PEAK"
                          topLabel="OSC"
                          bottomLabel="0"
                          cap="white"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.peak}
                          onChange={(v) => updateParam('peak', v)}
                          title={`VCF Peak: ${Math.round(params.peak * 100)}% · 100 kΩ(A) + 10 µF`}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9px] font-semibold tracking-[0.06em] text-[#E1E6ED]">
                      VOLTAGE CONTROLLED FILTER
                    </div>
                  </div>

                  {/* GAP: VCF -> VCA (29px) */}
                  <div aria-hidden="true" />

                  {/* COL 7: VCA (83px) */}
                  <div
                    data-route="vca-box"
                    className="relative border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] pl-1 pr-3 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      VCA
                    </div>
                    <div className="flex justify-center">
                      {learnSlot(
                        'vcaInitialGain',
                        <KawaiFader
                          label="GAIN"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcaInitialGain}
                          onChange={(v) => updateParam('vcaInitialGain', v)}
                          title={`VCA Gain: ${(vcaGainLoaded(params.vcaInitialGain) * 10).toFixed(2)} V (cargado 470 kΩ) · 50 kΩ(B)`}
                        />
                      )}
                    </div>
                    <div className="h-[10px]" />
                  </div>

                  {/* GAP: VCA -> HPF (14px) */}
                  <div aria-hidden="true" />

                  {/* COL 8: HPF (83px) */}
                  <div
                    data-route="hpf-box"
                    className="relative border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] pl-1 pr-3 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      HPF
                    </div>
                    <div className="flex justify-center">
                      {learnSlot(
                        'hpfHz',
                        <KawaiFader
                          label="CUT OFF"
                          topLabel="16kHz"
                          bottomLabel="10Hz"
                          cap="black"
                          min={0}
                          max={1}
                          step={0.005}
                          value={hpfToNorm(params.hpfHz)}
                          onChange={(v) => updateParam('hpfHz', normToHpf(v))}
                          title={`HPF RC: ${fmtHz(params.hpfHz)} Hz (${Math.round(hpfResistanceOhm(hpfToNorm(params.hpfHz)) / 1000)} kΩ / 3.3 nF) · panel 10 Hz–16 kHz / RC 24.1 Hz–48.2 kHz`}
                        />
                      )}
                    </div>
                    <div className="h-[10px]" />
                  </div>
                </div>

                {/* === BOTTOM ROW (EXACT MEASURED 1260px SILKSCREEN ALIGNMENT) === */}
                <div className={`relative z-10 grid ${botGridCols} items-stretch h-[176px] mt-[15px] shrink-0`}>
                  {/* VOLUME — RED CAP (87px, left-aligned with ENV I) */}
                  <div className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] pl-1 pr-3 pt-2 pb-1.5 flex flex-col justify-center items-center">
                    {learnSlot(
                      'masterVolume',
                      <KawaiFader
                        label="VOLUME"
                        cap="red"
                        min={0}
                        max={1}
                        step={0.01}
                        value={params.masterVolume}
                        onChange={(v) => updateParam('masterVolume', v)}
                        title={`Volume: ${Math.round(params.masterVolume * 100)}% · 10 kΩ(B) [LOW OUT -30.6 dB]`}
                      />
                    )}
                  </div>

                  {/* GAP: VOL -> PORTA (11px) */}
                  <div aria-hidden="true" />

                  {/* PORTAMENTO (148px, right edge === ENV II left edge) */}
                  <div className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-2.5 pt-2 pb-1.5 flex flex-col justify-between">
                    <div className="flex items-center justify-around gap-1">
                      {learnSlot(
                        'portamentoMode',
                        <SlideSwitch<PortamentoMode>
                          ariaLabel="Modo de portamento"
                          bottomLabel="MODE"
                          value={params.portamentoMode}
                          onChange={(v) => updateParam('portamentoMode', v)}
                          options={[
                            { id: 'A', label: 'A' },
                            { id: 'B', label: 'B' },
                            { id: 'C', label: 'C' },
                          ]}
                        />
                      )}
                      {learnSlot(
                        'portamentoTime',
                        <KawaiFader
                          topLabel="LONG"
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.portamentoTime}
                          onChange={(v) => updateParam('portamentoTime', v)}
                          title={`Portamento: ${params.portamentoTime > 0.005 ? `τ=${portamentoTauSec(params.portamentoTime).toFixed(2)} s` : 'bypass'} · 560 kΩ + 2 MΩ(A) / C_eq=2 µF`}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9.5px] font-bold tracking-[0.07em] text-[#FFFFFF]">
                      PORTAMENTO
                    </div>
                  </div>

                  {/* GAP: PORTA -> LFO (25px) */}
                  <div aria-hidden="true" />

                  {/* LFO (167px, right edge === ENV II right edge) */}
                  <div
                    data-route="lfo-box"
                    className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-3 pt-1.5 pb-1.5 flex flex-col justify-between"
                  >
                    <div className="text-center font-sans text-[11px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-none">
                      LFO
                    </div>
                    <div className="flex items-center justify-around gap-2">
                      {learnSlot(
                        'lfoRateHz',
                        <KawaiFader
                          topLabel="50Hz"
                          bottomLabel="0.03Hz"
                          cap="grey"
                          showTicks={true}
                          showTickNumbers={false}
                          heightClass="h-[96px]"
                          min={0}
                          max={1}
                          step={0.005}
                          value={lfoToNorm(params.lfoRateHz)}
                          onChange={(v) => updateParam('lfoRateHz', normToLfo(v))}
                          title={`LFO Rate: ${params.lfoRateHz < 1 ? params.lfoRateHz.toFixed(2) : params.lfoRateHz.toFixed(1)} Hz · ${lfoWiperVoltage(lfoToNorm(params.lfoRateHz)).toFixed(2)} V (50 kΩ A continuo)`}
                        />
                      )}
                      {learnSlot(
                        'lfoWave',
                        <SlideSwitch<LfoWave>
                          ariaLabel="Forma de onda LFO"
                          value={params.lfoWave}
                          onChange={(v) => updateParam('lfoWave', v)}
                          options={[
                            { id: 'triangle', label: <WaveIcon kind="tri" />, title: 'Triangular' },
                            { id: 'saw', label: <WaveIcon kind="saw" />, title: 'Diente de sierra' },
                            { id: 'square', label: <WaveIcon kind="sq" />, title: 'Cuadrada' },
                          ]}
                        />
                      )}
                    </div>
                    <div className="text-center font-sans text-[9.5px] font-bold tracking-[0.07em] text-[#FFFFFF]">
                      LOW FREQUENCY OSC.
                    </div>
                  </div>

                  {/* GAP: LFO -> VCO MOD (11px, exact match to ENV II -> VCO) */}
                  <div aria-hidden="true" />

                  {/* VCO MOD SLIDERS (202px, directly centered beneath VCO box) */}
                  <div className="flex items-end justify-between pr-2 pb-1">
                    <div data-route="vco-mod-delay">
                      {learnSlot(
                        'vcoDelayVib',
                        <KawaiFader
                          label="DELAY VIB."
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcoDelayVib}
                          onChange={(v) => updateParam('vcoDelayVib', v)}
                          title={`Delay Vib.: ${Math.round(params.vcoDelayVib * 100)}% · 50 kΩ(A) [rampa 340 ms]`}
                        />
                      )}
                    </div>
                    <div data-route="vco-mod-lfo">
                      {learnSlot(
                        'vcoLfo',
                        <KawaiFader
                          label="LFO"
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcoLfo}
                          onChange={(v) => updateParam('vcoLfo', v)}
                          title={`VCO LFO: ${Math.round(params.vcoLfo * 100)}% · 50 kΩ(A) → 150 kΩ`}
                        />
                      )}
                    </div>
                    <div data-route="vco-mod-env">
                      {learnSlot(
                        'vcoEnv',
                        <KawaiFader
                          label="ENV"
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcoEnv}
                          onChange={(v) => updateParam('vcoEnv', v)}
                          title={`VCO ENV: ${Math.round(params.vcoEnv * 100)}% · 50 kΩ(A) → 560 kΩ`}
                        />
                      )}
                    </div>
                  </div>

                  {/* INTER-SECTION SWITCHES (162px, directly beneath WAVE + AUDIO IN/NOISE) */}
                  <div className="flex items-center justify-between px-3 pb-1">
                    <div data-route="vco-env-sw">
                      {learnSlot(
                        'vcoEnvSource',
                        <SlideSwitch<VcoEnvSource>
                          ariaLabel="Envolvente para VCO"
                          topLabel="ENV I"
                          bottomLabel="ENV II"
                          value={params.vcoEnvSource}
                          onChange={(v) => updateParam('vcoEnvSource', v)}
                          options={[
                            { id: 'ENV1', label: '▲' },
                            { id: 'ENV2', label: '▼' },
                          ]}
                        />
                      )}
                    </div>
                    <div data-route="vcf-mod-sw">
                      {learnSlot(
                        'vcfModSource',
                        <SlideSwitch<VcfModSource>
                          ariaLabel="Fuente modulación VCF"
                          bottomLabel="EXP.P CV"
                          value={params.vcfModSource}
                          onChange={(v) => updateParam('vcfModSource', v)}
                          options={[
                            { id: 'SAW', label: <WaveIcon kind="saw" />, title: 'VCO Diente de sierra → VCF' },
                            { id: 'SQ', label: <WaveIcon kind="sq" />, title: 'VCO Cuadrada → VCF' },
                            { id: 'EXP', label: 'CV', title: 'Pedal de expresión / CV' },
                          ]}
                        />
                      )}
                    </div>
                  </div>

                  {/* VCF MOD SLIDERS (238px, directly centered beneath VCF box) */}
                  <div className="flex items-end justify-around px-2 pb-1">
                    <div data-route="vcf-mod-exp">
                      {learnSlot(
                        'vcfExp',
                        <KawaiFader
                          label={params.vcfModSource === 'EXP' ? 'EXP.' : 'VCO'}
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcfExp}
                          onChange={(v) => updateParam('vcfExp', v)}
                          title={`VCF ${params.vcfModSource === 'EXP' ? 'EXP.' : 'VCO FM'}: ${Math.round(params.vcfExp * 100)}% · 50 kΩ(A) → 82 kΩ`}
                        />
                      )}
                    </div>
                    <div data-route="vcf-mod-lfo">
                      {learnSlot(
                        'vcfLfo',
                        <KawaiFader
                          label="LFO"
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcfLfo}
                          onChange={(v) => updateParam('vcfLfo', v)}
                          title={`VCF LFO: ${Math.round(params.vcfLfo * 100)}% · 50 kΩ(A) → 82 kΩ`}
                        />
                      )}
                    </div>
                    <div data-route="vcf-mod-env1">
                      {learnSlot(
                        'vcfEnvI',
                        <KawaiFader
                          label="ENV I"
                          cap="grey"
                          min={0}
                          max={1}
                          step={0.01}
                          value={params.vcfEnvI}
                          onChange={(v) => updateParam('vcfEnvI', v)}
                          title={`VCF ENV I: ${Math.round(params.vcfEnvI * 100)}% · 50 kΩ(A) → 100 kΩ`}
                        />
                      )}
                    </div>
                  </div>

                  {/* GAP: VCF MOD -> VCA MOD (29px) */}
                  <div aria-hidden="true" />

                  {/* VCA MODULATION (83px, exact center under VCA box) */}
                  <div className="flex flex-col items-center justify-center pt-5">
                    <div data-route="vca-mod-sw">
                      {learnSlot(
                        'vcaModSource',
                        <SlideSwitch<VcaModSource>
                          ariaLabel="Modulación de VCA"
                          topLabel="KYBD"
                          bottomLabel="ENV II"
                          value={params.vcaModSource}
                          onChange={(v) => updateParam('vcaModSource', v)}
                          options={[
                            { id: 'KYBD', label: '▲' },
                            { id: 'ENV2', label: '▼' },
                          ]}
                        />
                      )}
                    </div>
                  </div>

                  {/* GAP: VCA MOD -> POWER (14px) */}
                  <div aria-hidden="true" />

                  {/* POWER BLOCK (83px, exact alignment under HPF box) */}
                  <div className="border-[1.6px] border-[#E8ECF2]/90 rounded-[6px] px-2 py-3 flex flex-col items-center justify-between">
                    <span
                      className={`w-4 h-4 rounded-full transition-shadow ${audioOn ? 'kawai-jewel-on' : 'kawai-jewel-off'}`}
                      aria-label={audioOn ? 'Encendido' : 'Apagado'}
                    />
                    <span className="font-mono text-[8.5px] text-[#E6EBF1] tracking-wider">ON</span>
                    <button
                      type="button"
                      onClick={togglePower}
                      aria-label={audioOn ? 'Apagar sintetizador' : 'Encender sintetizador'}
                      className="w-12 h-12 rounded-full cursor-pointer border-2 border-[#525A66] shadow-[0_4px_10px_rgba(0,0,0,0.88),inset_0_2px_4px_rgba(255,255,255,0.2)] flex items-center justify-center active:scale-95 transition-transform"
                      style={{
                        background: audioOn
                          ? 'radial-gradient(circle at 40% 35%, #2D3239 0%, #14171B 75%, #07080A 100%)'
                          : 'radial-gradient(circle at 40% 35%, #3B414A 0%, #191C21 75%, #0A0C0F 100%)',
                      }}
                    >
                      <span className="w-7 h-7 rounded-full border border-[#616A78]/70" />
                    </button>
                    <span className="font-sans text-[9.5px] font-bold tracking-[0.08em] text-[#FFFFFF]">POWER</span>
                  </div>
                </div>

                {/* === SIGNATURE BOTTOM BRANDING BAR === */}
                <div data-route="brand-bar" className="relative z-10 flex items-center gap-4 mt-auto pt-2 shrink-0">
                  <div className="border-[1.8px] border-[#F0F4F8] px-3 py-0.5 rounded-[1px] shrink-0">
                    <span className="font-serif text-[20px] font-bold tracking-[0.12em] text-[#F8FAFC] leading-none block">
                      HAWAI
                    </span>
                  </div>
                  <div className="h-[8px] bg-[#46B2E8] flex-1 rounded-[1px]" />
                  <div className="font-display italic font-semibold text-[24px] tracking-tight text-[#46B2E8] leading-none whitespace-nowrap shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
                    Synthesizer-100F
                  </div>
                  <div className="h-[8px] bg-[#46B2E8] w-16 rounded-[1px] shrink-0" />
                </div>
              </div>

              {/* Keybed shadow gap */}
              <div className="h-[5px] bg-[#060709] shrink-0" />

              {/* === 37-KEY (F2–F5) SCULPTED KEYBOARD WITH FL STUDIO SPLIT LEGENDS === */}
              <div className="relative flex flex-1 select-none bg-[#0A0C0F] touch-none">
                {whiteKeys.map((wk) => {
                  const pressed = activeNotes.includes(wk.midi);
                  const legend = keyLegendMap.get(wk.midi);
                  return (
                    <button
                      key={wk.midi}
                      type="button"
                      onPointerDown={(e) => handleKeyPointerDown(e, wk.midi)}
                      onPointerUp={(e) => handleKeyPointerUp(e, wk.midi)}
                      onPointerCancel={(e) => handleKeyPointerUp(e, wk.midi)}
                      onPointerLeave={(e) => handleKeyPointerLeave(e, wk.midi)}
                      onLostPointerCapture={(e) => handleKeyPointerUp(e, wk.midi)}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`flex-1 border-r border-b border-[#8B887D]/70 rounded-b-[3px] flex flex-col items-center justify-end pb-1.5 leading-tight font-mono transition-transform duration-75 cursor-pointer ${
                        pressed ? 'kawai-white-key-active text-[#1E2228]' : 'kawai-white-key text-[#5A574E]/85 hover:brightness-[1.03]'
                      }`}
                    >
                      {legend?.upper && <span className="text-[10px] font-bold text-[#1B6E99]">{legend.upper}</span>}
                      {legend?.lower && <span className="text-[9.5px] font-semibold text-[#5A574E]/85">{legend.lower}</span>}
                    </button>
                  );
                })}

                {KEYBOARD_KEYS.map((k, idx) => {
                  if (!k.isBlack) return null;
                  const whitesBefore = KEYBOARD_KEYS.slice(0, idx).filter((x) => !x.isBlack).length;
                  const leftPct = (whitesBefore / whiteKeys.length) * 100;
                  const pressed = activeNotes.includes(k.midi);
                  const legend = keyLegendMap.get(k.midi);
                  return (
                    <button
                      key={k.midi}
                      type="button"
                      onPointerDown={(e) => handleKeyPointerDown(e, k.midi)}
                      onPointerUp={(e) => handleKeyPointerUp(e, k.midi)}
                      onPointerCancel={(e) => handleKeyPointerUp(e, k.midi)}
                      onPointerLeave={(e) => handleKeyPointerLeave(e, k.midi)}
                      onLostPointerCapture={(e) => handleKeyPointerUp(e, k.midi)}
                      onContextMenu={(e) => e.preventDefault()}
                      style={{ left: `calc(${leftPct}% - 1.55%)`, width: '3.1%' }}
                      className={`absolute top-0 h-[62%] rounded-b-[3px] z-10 flex flex-col items-center justify-end pb-1.5 leading-tight font-mono cursor-pointer transition-transform duration-75 ${
                        pressed ? 'kawai-black-key-active text-[#46B2E8]' : 'kawai-black-key text-[#9AA5B4]/80'
                      }`}
                    >
                      {legend?.upper && <span className="text-[9px] font-bold text-[#46B2E8]">{legend.upper}</span>}
                      {legend?.lower && <span className="text-[8.5px] font-semibold text-[#9AA5B4]/80">{legend.lower}</span>}
                    </button>
                  );
                })}
              </div>

              {/* Bottom Walnut Front Rail */}
              <div className="h-[16px] kawai-walnut-rail w-full shrink-0" />
            </div>

            {/* Right Walnut End Cheek */}
            <div className="w-[26px] kawai-walnut-side shrink-0 flex flex-col justify-between py-7 items-center">
              <span className="w-3 h-3 rounded-full bg-[#1C1F24] border border-[#525861] shadow-inner opacity-65" />
              <span className="w-3 h-3 rounded-full bg-[#1C1F24] border border-[#525861] shadow-inner opacity-65" />
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* BOTTOM BAR: centered synth controls + centered mini pedal slots */}
      <div className="shrink-0 flex flex-col items-center gap-1.5 border border-[#242C38] bg-[#14181F] rounded-md px-2.5 py-1.5">
        {/* Synth controls row */}
        <div className="w-full flex flex-wrap items-center justify-center gap-1.5 min-w-0">
          <select
            aria-label="Preset"
            value={activePresetId}
            onChange={(e) => {
              const all = [...MANUAL_REGISTRATION_PRESETS, ...userPresets, ...FACTORY_BANK_PRESETS];
              const p = all.find((x) => x.id === e.target.value);
              if (p) applyPreset(p);
              e.currentTarget.blur();
            }}
            className="h-[24px] max-w-[165px] bg-[#0D1014] border border-[#242C38] hover:border-[#46B2E8] text-[#E8ECF2] text-[10.5px] rounded px-1.5 outline-none cursor-pointer"
          >
            <optgroup label="Manual 100F (p. 20–24)" className="bg-[#14181F] text-[#9AA5B4]">
              {MANUAL_REGISTRATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#14181F] text-[#E8ECF2]">
                  {p.name}{p.keyHint ? ` (${p.keyHint.replace('Tecla ', '')})` : ''}
                </option>
              ))}
            </optgroup>
            {userPresets.length > 0 && (
              <optgroup label="Mis presets" className="bg-[#14181F] text-[#9AA5B4]">
                {userPresets.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#14181F] text-[#E8ECF2]">
                    {p.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Fábrica / Demo" className="bg-[#14181F] text-[#9AA5B4]">
              {FACTORY_BANK_PRESETS.map((p) => (
                <option key={p.id} value={p.id} className="bg-[#14181F] text-[#E8ECF2]">
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            onClick={() => openPresetBank(true)}
            title="Guardar sonido actual como preset propio"
            className="inline-flex items-center gap-1 px-1.5 h-[24px] text-[10px] border border-[#242C38] bg-[#0D1014] rounded text-[#9AA5B4] hover:text-[#E8ECF2] hover:border-[#46B2E8] cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3 h-3" />
            Guardar
          </button>
          <button
            type="button"
            onClick={() => openPresetBank(false)}
            title="Abrir banco de presets (manual p. 20–24, propios y fábrica)"
            className="inline-flex items-center gap-1 px-1.5 h-[24px] text-[10px] border border-[#242C38] bg-[#0D1014] rounded text-[#9AA5B4] hover:text-[#E8ECF2] hover:border-[#46B2E8] cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-3 h-3" />
            Banco
          </button>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setScopeMode((m) => (m === 'wave' ? 'fft' : 'wave'))}
              title="Cambiar entre onda y espectro FFT"
              className="px-1.5 h-[24px] text-[9.5px] font-mono rounded bg-[#0D1014] border border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
            >
              {scopeMode === 'wave' ? 'ONDA' : 'FFT'}
            </button>
            <canvas
              ref={canvasRef}
              width={130}
              height={24}
              className="w-[100px] xl:w-[130px] h-[24px] rounded border border-[#242C38] bg-[#090C10] block"
            />
          </div>

          <div
            className="flex items-center gap-0.5 bg-[#0D1014] border border-[#242C38] rounded px-1 h-[24px] text-[9.5px] font-mono"
            title="División estilo FL Studio: Z-M / , . ; / (octava inferior) y Q-P (octava superior). Atajos: [ y ]"
          >
            <button
              type="button"
              onClick={() => setBaseOctave((o) => Math.max(1, o - 1))}
              className="px-1 text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
              aria-label="Bajar octava"
            >
              −
            </button>
            <span className="text-[#E8ECF2] tabular-nums whitespace-nowrap">C{baseOctave}–C{baseOctave + 1}</span>
            <button
              type="button"
              onClick={() => setBaseOctave((o) => Math.min(4, o + 1))}
              className="px-1 text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
              aria-label="Subir octava"
            >
              +
            </button>
          </div>

          <div className="flex items-center gap-1 bg-[#0D1014] border border-[#242C38] rounded px-1 h-[24px]">
            {([
              ['220v50', '220V'],
              ['100v60', '100V'],
              ['clean', '0V'],
            ] as [MainsMode, string][]).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                title={
                  mode === '220v50'
                    ? 'Fuente 220 V / 50 Hz (Argentina)'
                    : mode === '100v60'
                    ? 'Fuente 100 V / 60 Hz (Japón original)'
                    : 'Fuente ideal limpia'
                }
                onClick={() => updateParam('mainsMode', mode)}
                className={`px-1 py-0.5 text-[9.5px] leading-tight font-mono rounded-[2px] cursor-pointer whitespace-nowrap ${
                  params.mainsMode === mode
                    ? mode === '220v50'
                      ? 'bg-[#D98A2B] text-[#0D1014] font-semibold'
                      : mode === '100v60'
                      ? 'bg-[#46B2E8] text-[#0D1014] font-semibold'
                      : 'bg-[#28313E] text-[#E8ECF2]'
                    : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
                }`}
              >
                {label}
              </button>
            ))}
            {params.mainsMode !== 'clean' && (
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={params.mainsAmount}
                onChange={(e) => updateParam('mainsAmount', Number(e.target.value))}
                onDoubleClick={() => updateParam('mainsAmount', DEFAULT_SYNTH_PARAMS.mainsAmount)}
                onPointerUp={(e) => e.currentTarget.blur()}
                onPointerCancel={(e) => e.currentTarget.blur()}
                aria-label="Nivel de corriente eléctrica"
                title={`Nivel de corriente: ${Math.round(params.mainsAmount * 100)}%`}
                className="w-[36px] synth-slider"
              />
            )}
          </div>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#0D1014] border border-[#242C38] rounded h-[24px]">
            <button
              onClick={() => updateParam('topologyMode', 'factory')}
              className={`px-1.5 py-0.5 text-[9.5px] leading-tight font-mono rounded-[2px] cursor-pointer whitespace-nowrap ${
                params.topologyMode === 'factory' ? 'bg-[#46B2E8] text-[#0D1014] font-semibold' : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
              }`}
            >
              Orig
            </button>
            <button
              onClick={() => updateParam('topologyMode', 'mod470')}
              className={`px-1.5 py-0.5 text-[9.5px] leading-tight font-mono rounded-[2px] cursor-pointer whitespace-nowrap ${
                params.topologyMode === 'mod470' ? 'bg-[#34D399] text-[#0D1014] font-semibold' : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
              }`}
            >
              470Ω
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setMidiLearnMode((v) => {
                if (v) setLearningParam(null);
                return !v;
              });
            }}
            title="Activar selección rápida en el panel para asignar controles MIDI externos"
            className={`inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] font-mono rounded border cursor-pointer whitespace-nowrap transition-colors ${
              midiLearnMode
                ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0D1014] font-semibold'
                : 'bg-[#0D1014] border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2]'
            }`}
          >
            <Sliders className="w-2.5 h-2.5" />
            Learn
          </button>

          <button
            type="button"
            onClick={() => setShowMidiModal(true)}
            title="Configurar superficie MIDI y tabla de CC"
            className={`inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] font-mono rounded border cursor-pointer whitespace-nowrap ${
              midiDevices.length > 0
                ? 'bg-[#46B2E8]/15 border-[#46B2E8]/70 text-[#E8ECF2]'
                : 'bg-[#0D1014] border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2]'
            }`}
          >
            <Cable className="w-2.5 h-2.5" />
            MIDI{assignedCount > 0 ? `(${assignedCount})` : ''}
          </button>

          <button
            onClick={() => setShowRefs(true)}
            title="Ver fotos reales Hawai 100F"
            className="inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] border border-[#242C38] bg-[#0D1014] rounded text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-2.5 h-2.5" />
            Fotos
          </button>

          <AudioPerfMeter engineRef={engineRef} audioOn={audioOn} />
        </div>

        {/* Centered mini pedal slots */}
        <div className="w-full flex items-center justify-center pt-1.5 border-t border-[#242C38]/70 shrink-0">
          <TeiscoPedalboard slots={pedalSlots} onChange={setPedalSlots} onLiveChange={handlePedalLiveChange} />
        </div>
      </div>

      {/* MIDI Surface & CC Learn Modal */}
      {showMidiModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Asignación MIDI y controladores"
          onClick={() => setShowMidiModal(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] flex flex-col border border-[#323D4D] bg-[#14181F] rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#242C38]">
              <div>
                <h2 className="text-sm font-semibold text-[#E8ECF2]">Control MIDI y asignación rápida</h2>
                <p className="text-xs text-[#9AA5B4]">
                  Activá <strong className="text-[#F59E0B]">Learn</strong> para tocar cualquier fader/llave del panel y mover tu controlador, o asigná desde la lista.
                </p>
              </div>
              <button
                onClick={() => setShowMidiModal(false)}
                aria-label="Cerrar"
                className="p-1 rounded text-[#9AA5B4] hover:text-[#E8ECF2] hover:bg-[#1E2530] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b border-[#242C38] bg-[#0D1014] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-[#9AA5B4]">
                  Estado:{' '}
                  <strong className={midiStatus === 'ok' ? 'text-[#34D399]' : 'text-[#F59E0B]'}>
                    {midiDevices.length > 0
                      ? `${midiDevices.length} entrada${midiDevices.length > 1 ? 's' : ''}`
                      : midiStatus === 'ok'
                      ? 'Sin dispositivos'
                      : 'No conectado'}
                  </strong>
                </span>
                {latencyMs !== null && (
                  <span className="font-mono text-[#9AA5B4]">
                    Latencia: <strong className="text-[#E8ECF2]">{latencyMs} ms</strong>
                  </span>
                )}
                {lastMidiCc && (
                  <span className="font-mono text-[#46B2E8]">
                    Último CC: {lastMidiCc.cc} ({lastMidiCc.val})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={connectMidi}
                  className="px-2 py-1 rounded border border-[#323D4D] bg-[#14181F] text-[#E8ECF2] hover:bg-[#1E2530] cursor-pointer"
                >
                  Reconectar
                </button>
                <button
                  type="button"
                  onClick={panicAllNotesOff}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#323D4D] bg-[#14181F] text-[#E8ECF2] hover:bg-[#1E2530] cursor-pointer"
                >
                  <VolumeX className="w-3 h-3" />
                  All Notes Off
                </button>
                <button
                  type="button"
                  onClick={resetMidiBindings}
                  className="px-2 py-1 rounded border border-[#323D4D] bg-[#14181F] text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
                >
                  Restaurar CC
                </button>
              </div>
            </div>

            {midiError && (
              <div className="px-4 py-2 text-xs bg-[#F59E0B]/10 border-b border-[#F59E0B]/30 text-[#F5C16C]">
                {midiError}
              </div>
            )}

            {midiDevices.length > 0 && (
              <div className="px-4 py-2 border-b border-[#242C38] text-xs text-[#9AA5B4]">
                Entradas detectadas: <span className="text-[#E8ECF2] font-mono">{midiDevices.join(' · ')}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-2">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="text-left text-[#6D7888] border-b border-[#242C38] font-mono">
                    <th className="py-1.5 pr-2">Sección</th>
                    <th className="py-1.5 pr-2">Parámetro</th>
                    <th className="py-1.5 pr-2">CC</th>
                    <th className="py-1.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {MIDI_CONTROLLABLE_PARAMS.map((desc) => {
                    const cc = midiMap[desc.key];
                    const isLearning = learningParam === desc.key;
                    return (
                      <tr key={desc.key} className="border-b border-[#1E2530]/80 hover:bg-white/[0.02]">
                        <td className="py-1.5 pr-2 font-mono text-[#6D7888] whitespace-nowrap">{desc.section}</td>
                        <td className="py-1.5 pr-2 text-[#E8ECF2]">{desc.label}</td>
                        <td className="py-1.5 pr-2 font-mono text-[#46B2E8] whitespace-nowrap">
                          {cc !== undefined ? `CC ${cc}` : '—'}
                        </td>
                        <td className="py-1.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setLearningParam(isLearning ? null : desc.key)}
                              className={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${
                                isLearning
                                  ? 'bg-[#F59E0B] text-[#0D1014] font-semibold'
                                  : 'bg-[#0D1014] border border-[#323D4D] text-[#E8ECF2] hover:border-[#46B2E8]'
                              }`}
                            >
                              {isLearning ? 'Esperando CC…' : 'Asignar'}
                            </button>
                            {cc !== undefined && (
                              <button
                                type="button"
                                onClick={() => clearMidiBinding(desc.key)}
                                className="px-1.5 py-0.5 rounded text-[#6D7888] hover:text-[#EF4444] cursor-pointer"
                                title="Quitar asignación"
                              >
                                Quitar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-2 border-t border-[#242C38] bg-[#0D1014] text-[11px] text-[#9AA5B4] flex flex-wrap items-center justify-between gap-2">
              <span>Teclado PC estilo FL Studio: fila baja <strong className="text-[#E8ECF2] font-mono">Z–M , . ; /</strong> · fila alta <strong className="text-[#E8ECF2] font-mono">Q–P</strong> · octava <strong className="text-[#E8ECF2] font-mono">[ ]</strong></span>
              <span>Corte de emergencia: <strong className="text-[#E8ECF2] font-mono">Esc</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* Reference Photos Overlay Modal */}
      {showRefs && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Fotos reales Hawai Synthesizer-100F"
          onClick={() => setShowRefs(false)}
        >
          <div
            className="w-full max-w-4xl border border-[#323D4D] bg-[#14181F] rounded-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#242C38]">
              <h2 className="text-sm font-semibold text-[#E8ECF2]">Referencias reales · Hawai Synthesizer-100F</h2>
              <button
                onClick={() => setShowRefs(false)}
                aria-label="Cerrar"
                className="p-1 rounded text-[#9AA5B4] hover:text-[#E8ECF2] hover:bg-[#1E2530] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <figure className="space-y-1.5">
                <img
                  src="/assets/aistudio/Kawai-S100F-Synthesizer-01_57bed4a2.jpg"
                  alt="Hawai Synthesizer-100F vista frontal de referencia"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto rounded border border-[#242C38] bg-white object-contain"
                />
                <figcaption className="text-xs text-[#9AA5B4]">Vista frontal</figcaption>
              </figure>
              <figure className="space-y-1.5">
                <img
                  src="/assets/aistudio/images_a4d752a8.jfif"
                  alt="Hawai Synthesizer-100F vista trasera de conectores"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto rounded border border-[#242C38] bg-white object-contain"
                />
                <figcaption className="text-xs text-[#9AA5B4]">Vista trasera (CV / EXP / salidas)</figcaption>
              </figure>
            </div>
          </div>
        </div>
      )}

      <PresetBankModal
        open={showPresetBank}
        focusSave={focusSaveInBank}
        onClose={() => setShowPresetBank(false)}
        activePresetId={activePresetId}
        manualPresets={MANUAL_REGISTRATION_PRESETS}
        factoryPresets={FACTORY_BANK_PRESETS}
        userPresets={userPresets}
        onLoadPreset={applyPreset}
        onCreatePreset={handleCreateUserPreset}
        onOverwriteActive={handleOverwriteUserPreset}
        onRenamePreset={handleRenameUserPreset}
        onDeletePreset={handleDeleteUserPreset}
      />
    </div>
  );
}
