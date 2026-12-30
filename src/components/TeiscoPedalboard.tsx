import { memo, useEffect, useRef, useState } from 'react';
import { ChevronRight, Plus, X } from 'lucide-react';
import {
  TEISCO_PEDAL_MAP,
  XEISCO_LARGE_PEDALS,
  XEISCO_MINI_PEDALS,
  createPedalSlot,
  formatPs3DelayMs,
  formatPs3Pitch,
  getPs3ModeMeta,
  type PedalPattern,
  type PedalSlotState,
  type TeiscoPedalDef,
  type TeiscoPedalId,
} from '../audio/teiscoPedals';

function PedalSelectOptions() {
  return (
    <>
      <option value="none" className="bg-[#14181F] text-[#9AA5B4]">— Quitar pedal —</option>
      <optgroup label="Xeisco Pedals (Grandes)" className="bg-[#14181F] text-[#F59E0B]">
        {XEISCO_LARGE_PEDALS.map((p) => (
          <option key={p.id} value={p.id} className="bg-[#14181F] text-white">
            {p.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="Xeisco Mini / Especiales" className="bg-[#14181F] text-[#93C5FD]">
        {XEISCO_MINI_PEDALS.map((p) => (
          <option key={p.id} value={p.id} className="bg-[#14181F] text-white">
            {p.name}
          </option>
        ))}
      </optgroup>
    </>
  );
}

function getPatternStyle(pattern: PedalPattern, accent: string): React.CSSProperties {
  if (pattern === 'waves') {
    return {
      backgroundImage: `repeating-radial-gradient(circle at 18% 92%, transparent 0 7px, ${accent}26 7px 9px)`,
    };
  }
  if (pattern === 'stripes') {
    return {
      backgroundImage: `repeating-linear-gradient(-38deg, transparent 0 8px, ${accent}22 8px 11px)`,
    };
  }
  if (pattern === 'grid') {
    return {
      backgroundImage: `linear-gradient(${accent}20 1px, transparent 1px), linear-gradient(90deg, ${accent}20 1px, transparent 1px)`,
      backgroundSize: '10px 10px',
    };
  }
  if (pattern === 'dots') {
    return {
      backgroundImage: `radial-gradient(${accent}2E 1.4px, transparent 1.4px)`,
      backgroundSize: '9px 9px',
    };
  }
  if (pattern === 'rays') {
    return {
      backgroundImage: `repeating-conic-gradient(from 0deg at 50% 65%, ${accent}1E 0deg 14deg, transparent 14deg 28deg)`,
    };
  }
  return {
    backgroundImage: `radial-gradient(${accent}38 1px, transparent 1.3px), radial-gradient(#00000044 1.2px, transparent 1.6px)`,
    backgroundSize: '7px 7px, 5px 5px',
    backgroundPosition: '0 0, 3px 2px',
  };
}

function PedalKnob({
  label,
  value,
  defaultValue,
  accent,
  size = 34,
  subLabel,
  bossStyle = false,
  dimmed = false,
  onLive,
  onCommit,
}: {
  label: string;
  value: number;
  defaultValue: number;
  accent: string;
  size?: number;
  subLabel?: string;
  bossStyle?: boolean;
  dimmed?: boolean;
  onLive: (next: number) => void;
  onCommit: (next: number) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const valRef = useRef(value);
  const dragRef = useRef<{ startY: number; startVal: number; moved: boolean } | null>(null);
  const rafRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!dragRef.current) {
      valRef.current = value;
      if (btnRef.current) {
        btnRef.current.style.transform = `rotate(${-135 + value * 270}deg)`;
        btnRef.current.title = `${label}: ${Math.round(value * 100)}% (arrastrar vertical, rueda o doble clic para reset)`;
      }
    }
  }, [label, value]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const applyDom = (next: number) => {
    valRef.current = next;
    if (btnRef.current) {
      btnRef.current.style.transform = `rotate(${-135 + next * 270}deg)`;
      btnRef.current.title = `${label}: ${Math.round(next * 100)}% (arrastrar vertical, rueda o doble clic para reset)`;
    }
  };

  const scheduleLive = (next: number) => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      onLive(valRef.current);
    });
  };

  const angle = -135 + value * 270;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: valRef.current, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const next = Math.max(0, Math.min(1, dragRef.current.startVal + dy / 100));
    dragRef.current.moved = true;
    applyDom(next);
    scheduleLive(next);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (drag?.moved) {
      onCommit(valRef.current);
    }
    e.currentTarget.blur();
  };

  const onWheel = (e: React.WheelEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.04 : -0.04;
    const next = Math.max(0, Math.min(1, valRef.current + delta));
    applyDom(next);
    scheduleLive(next);
    if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = setTimeout(() => {
      wheelTimerRef.current = null;
      onCommit(valRef.current);
    }, 180);
  };

  return (
    <div className={`flex flex-col items-center gap-1 select-none shrink-0 transition-opacity ${dimmed ? 'opacity-40' : 'opacity-100'}`}>
      <button
        ref={btnRef}
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          applyDom(defaultValue);
          onCommit(defaultValue);
        }}
        onWheel={onWheel}
        title={`${label}: ${Math.round(value * 100)}% (arrastrar vertical, rueda o doble clic para reset)`}
        style={{
          width: size,
          height: size,
          background: bossStyle
            ? 'radial-gradient(circle at 50% 42%, #3A3F47 0%, #171A1F 58%, #0A0C0F 100%)'
            : 'radial-gradient(circle at 32% 28%, #464D57 0%, #191C22 60%, #090B0E 100%)',
          transform: `rotate(${angle}deg)`,
        }}
        className={`relative rounded-full shadow-[0_3px_6px_rgba(0,0,0,0.82)] cursor-ns-resize touch-none ${
          bossStyle
            ? 'border-2 border-[#0E1319] ring-1 ring-white/25'
            : 'border border-white/25'
        }`}
      >
        {bossStyle && (
          <span className="pointer-events-none absolute inset-[5px] rounded-full bg-gradient-to-br from-[#F3F4F6] via-[#CBD5E1] to-[#64748B] border border-black/40" />
        )}
        <span
          style={{ backgroundColor: accent }}
          className={`absolute left-1/2 -translate-x-1/2 rounded-full ${
            bossStyle ? 'top-[2px] w-[2.5px] h-[9px] shadow-[0_0_2px_rgba(0,0,0,0.9)]' : 'top-[3px] w-[2.5px] h-[8px]'
          }`}
        />
      </button>
      <span className="font-mono text-[8.5px] font-bold tracking-wider text-white/95 leading-none uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
        {label}
      </span>
      {subLabel !== undefined && (
        <span className="font-mono text-[8px] font-medium tabular-nums text-[#DBEAFE] leading-none">
          {subLabel}
        </span>
      )}
    </div>
  );
}

function ElJefePs3Popover({
  slot,
  idx,
  active,
  onSelectPedal,
  onClose,
  onToggleBypass,
  onModeChange,
  onLiveKnob,
  onCommitKnob,
}: {
  slot: PedalSlotState;
  idx: number;
  active: boolean;
  onSelectPedal: (id: TeiscoPedalId) => void;
  onClose: () => void;
  onToggleBypass: () => void;
  onModeChange: (mode: string) => void;
  onLiveKnob: (key: string, value: number) => void;
  onCommitKnob: (key: string, value: number) => void;
}) {
  const modeNum = Math.max(1, Math.min(11, Number.parseInt(slot.toggle || '7', 10) || 7));
  const meta = getPs3ModeMeta(modeNum);
  const modeNorm = (modeNum - 1) / 10;

  const balance = slot.knobs.balance ?? 0.5;
  const feedback = slot.knobs.feedback ?? 0.48;
  const delayTime = slot.knobs.delayTime ?? 0.45;
  const pitchA = slot.knobs.pitchA ?? 25 / 26;
  const pitchB = slot.knobs.pitchB ?? 20 / 26;
  const expVal = slot.knobs.exp ?? 0;

  const setModeFromNorm = (norm: number) => {
    const nextMode = Math.max(1, Math.min(11, Math.round(norm * 10) + 1));
    if (String(nextMode) !== slot.toggle) {
      onModeChange(String(nextMode));
    }
  };

  return (
    <div
      style={{
        background: 'linear-gradient(170deg, #276DAD 0%, #1B5387 48%, #0E3154 100%)',
        borderColor: '#69B1E4',
      }}
      className="relative w-[264px] rounded-[10px] border-2 p-2.5 shadow-[0_20px_48px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.34)] flex flex-col gap-2.5 overflow-hidden text-white"
    >
      {/* Subtle metallic enamel sheen */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 3px)',
        }}
      />

      {/* Header: slot pedal selector + close */}
      <div className="relative z-10 flex items-center gap-1.5">
        <select
          aria-label={`Cambiar pedal en slot ${idx + 1}`}
          value={slot.id}
          onChange={(e) => {
            onSelectPedal(e.target.value as TeiscoPedalId);
            e.currentTarget.blur();
          }}
          className="flex-1 min-w-0 bg-black/35 hover:bg-black/50 text-white font-mono text-[10px] font-bold rounded px-1.5 py-1 border border-white/25 outline-none cursor-pointer"
        >
          <PedalSelectOptions />
        </select>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="p-1 rounded bg-black/35 text-white/85 hover:text-white hover:bg-black/55 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Boss upper dark recessed control strip */}
      <div className="relative z-10 rounded-[6px] bg-[#0B2239]/55 border border-white/15 px-2 py-2.5 flex flex-col gap-2.5">
        {/* CHECK LED + Model silkscreen */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5">
            <span
              style={{
                backgroundColor: active ? '#EF4444' : '#3B1111',
                boxShadow: active ? '0 0 10px 2px rgba(239,68,68,0.95)' : 'inset 0 1px 2px rgba(0,0,0,0.85)',
              }}
              className="w-[9px] h-[9px] rounded-full border border-black/75"
            />
            <span className="font-mono text-[7.5px] font-bold tracking-[0.22em] text-white/85">CHECK</span>
          </div>
          <span className="font-mono text-[8px] tracking-[0.12em] text-[#CFE7FB] uppercase">
            Digital Pitch Shifter / Delay
          </span>
        </div>

        {/* Main 4 Boss PS-3 knobs */}
        <div className="grid grid-cols-4 gap-1 place-items-start">
          <PedalKnob
            label="BAL"
            value={balance}
            defaultValue={0.5}
            accent="#FFFFFF"
            size={36}
            bossStyle
            subLabel={`${Math.round(balance * 100)}%`}
            onLive={(v) => onLiveKnob('balance', v)}
            onCommit={(v) => onCommitKnob('balance', v)}
          />
          <PedalKnob
            label="F.BACK"
            value={feedback}
            defaultValue={0.48}
            accent="#FFFFFF"
            size={36}
            bossStyle
            subLabel={`${Math.round(feedback * 100)}%`}
            onLive={(v) => onLiveKnob('feedback', v)}
            onCommit={(v) => onCommitKnob('feedback', v)}
          />
          <PedalKnob
            label="D.TIME"
            value={delayTime}
            defaultValue={0.45}
            accent="#FFFFFF"
            size={36}
            bossStyle
            subLabel={formatPs3DelayMs(modeNum, delayTime)}
            onLive={(v) => onLiveKnob('delayTime', v)}
            onCommit={(v) => onCommitKnob('delayTime', v)}
          />
          <PedalKnob
            label="MODE"
            value={modeNorm}
            defaultValue={6 / 10}
            accent="#FACC15"
            size={36}
            bossStyle
            subLabel={`M${modeNum}`}
            onLive={setModeFromNorm}
            onCommit={setModeFromNorm}
          />
        </div>

        {/* Dual concentric Pitch A / Pitch B section */}
        <div className="pt-2 border-t border-white/15 grid grid-cols-2 gap-2 place-items-center">
          <PedalKnob
            label={meta.pitchALabel}
            value={pitchA}
            defaultValue={25 / 26}
            accent="#FFFFFF"
            size={40}
            bossStyle
            dimmed={!meta.pitchAActive}
            subLabel={meta.pitchAActive ? formatPs3Pitch(pitchA, meta.pitchADetune) : '—'}
            onLive={(v) => onLiveKnob('pitchA', v)}
            onCommit={(v) => onCommitKnob('pitchA', v)}
          />
          <PedalKnob
            label={meta.pitchBLabel}
            value={pitchB}
            defaultValue={20 / 26}
            accent="#38BDF8"
            size={40}
            bossStyle
            dimmed={!meta.pitchBActive}
            subLabel={meta.pitchBActive ? formatPs3Pitch(pitchB, meta.pitchBDetune) : '—'}
            onLive={(v) => onLiveKnob('pitchB', v)}
            onCommit={(v) => onCommitKnob('pitchB', v)}
          />
        </div>

        {/* Direct 11-mode selector */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[8px] font-mono text-[#BFDBFE] tracking-wider">
            <span>MODO {modeNum} / 11</span>
            <span className="truncate ml-2 text-white/90 font-semibold">{meta.category}</span>
          </div>
          <select
            aria-label="Seleccionar modo de El Jefe PS3"
            value={String(modeNum)}
            onChange={(e) => {
              onModeChange(e.target.value);
              e.currentTarget.blur();
            }}
            className="w-full bg-[#07192C]/85 hover:bg-[#07192C] text-white font-mono text-[9.5px] font-bold rounded px-2 py-1 border border-[#60A5FA]/45 outline-none cursor-pointer"
          >
            {TEISCO_PEDAL_MAP.get('el-jefe-ps3')?.toggle?.options.map((o) => (
              <option key={o.id} value={o.id} className="bg-[#0F1E30] text-white">
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {/* Mode 11: Expression pedal sweep */}
        {meta.hasExp && (
          <div className="pt-1.5 border-t border-white/15 flex flex-col gap-1">
            <div className="flex items-center justify-between font-mono text-[8px] text-[#E0F2FE]">
              <span>TALÓN ({formatPs3Pitch(pitchA, false)})</span>
              <span className="text-[#FACC15] font-bold tabular-nums">EXP {Math.round(expVal * 100)}%</span>
              <span>PUNTA ({formatPs3Pitch(pitchB, false)})</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={expVal}
              aria-label="Pedal de expresión"
              onChange={(e) => onLiveKnob('exp', Number(e.target.value))}
              onPointerUp={(e) => onCommitKnob('exp', Number((e.target as HTMLInputElement).value))}
              className="w-full h-1.5 accent-[#FACC15] cursor-ew-resize"
            />
          </div>
        )}
      </div>

      {/* Classic Boss ribbed black rubber footswitch tread plate */}
      <button
        type="button"
        onClick={(e) => {
          onToggleBypass();
          e.currentTarget.blur();
        }}
        title={active ? 'Activar bypass en El Jefe PS3' : 'Encender El Jefe PS3'}
        className="relative z-10 w-full rounded-[7px] bg-gradient-to-b from-[#23272E] via-[#15181C] to-[#0B0D10] border border-black/85 shadow-[0_5px_10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.14)] px-3 pt-2.5 pb-2 active:scale-[0.985] transition-transform cursor-pointer flex flex-col items-center gap-1.5"
      >
        <div
          className="w-full h-[14px] rounded-[2px] opacity-80"
          style={{
            backgroundImage: 'repeating-linear-gradient(180deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 1px, #090B0E 1px, #090B0E 3.5px)',
          }}
        />
        <div className="w-full flex items-center justify-between px-1">
          <span className="font-sans font-black italic text-[14px] tracking-[0.08em] text-[#F1F5F9] leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            EL JEFE
          </span>
          <span className="font-mono font-bold text-[10px] tracking-[0.14em] text-[#93C5FD] leading-none">
            PS3
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-[10px] h-[10px] rounded-full bg-gradient-to-b from-[#E5E7EB] to-[#6B7280] border border-black/80 shadow-inner" />
          <span className="font-mono text-[8px] tracking-[0.2em] text-white/70 uppercase">
            {active ? 'ACTIVO' : 'BYPASS'}
          </span>
        </div>
      </button>
    </div>
  );
}

function MetalToggle({
  label,
  valueLabel,
  active,
  position,
  accent,
  onClick,
}: {
  label: string;
  valueLabel: string;
  active: boolean;
  position: 'up' | 'mid' | 'down';
  accent: string;
  onClick: () => void;
}) {
  const offset = position === 'up' ? '-translate-y-[2.5px]' : position === 'down' ? 'translate-y-[2.5px]' : 'translate-y-0';
  return (
    <button
      type="button"
      onClick={(e) => {
        onClick();
        e.currentTarget.blur();
      }}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-black/40 border border-white/20 hover:border-white/40 cursor-pointer transition-colors"
    >
      <span className="w-[14px] h-[14px] rounded-full bg-gradient-to-b from-[#F3F4F6] via-[#9CA3AF] to-[#4B5563] border border-black/70 flex items-center justify-center shadow-inner shrink-0">
        <span className={`w-[5.5px] h-[5.5px] rounded-full bg-[#111827] transition-transform ${offset}`} />
      </span>
      <span className="font-mono text-[8.5px] font-bold tracking-wider uppercase whitespace-nowrap">
        <span className="text-white/75">{label}: </span>
        <span style={{ color: active ? accent : '#CBD5E1' }}>{valueLabel}</span>
      </span>
    </button>
  );
}

function XeiscoLargePopover({
  def,
  slot,
  idx,
  active,
  onSelectPedal,
  onClose,
  onToggleBypass,
  onToggleChange,
  onLiveKnob,
  onCommitKnob,
}: {
  def: TeiscoPedalDef;
  slot: PedalSlotState;
  idx: number;
  active: boolean;
  onSelectPedal: (id: TeiscoPedalId) => void;
  onClose: () => void;
  onToggleBypass: () => void;
  onToggleChange: (nextToggle: string) => void;
  onLiveKnob: (key: string, value: number) => void;
  onCommitKnob: (key: string, value: number) => void;
}) {
  const isBoost = def.id === 'xeisco-boost';
  const isDelay = def.id === 'xeisco-delay';
  const isDist = def.id === 'xeisco-distortion';
  const is24v = (slot.knobs.voltage ?? 1) >= 0.5;
  const tightOn = (slot.knobs.tight ?? 0) >= 0.5;
  const moreOn = (slot.knobs.moreOn ?? 0) >= 0.5;
  const distActive = !slot.bypassed;
  const delayMs = Math.round(40 + (slot.knobs.time ?? 0.5) * 560);
  const modelName = def.name.replace(/^Xeisco\s+/i, '').toUpperCase();

  // Exclude boolean switch keys stored in knobs from rotary knob rendering
  const rotaryKnobs = def.knobs.filter(
    (k) => k.key !== 'voltage' && k.key !== 'tight' && k.key !== 'moreOn'
  );

  const cycleMainToggle = () => {
    if (!def.toggle) return;
    const opts = def.toggle.options;
    const cur = opts.findIndex((o) => o.id === slot.toggle);
    onToggleChange(opts[(cur + 1) % opts.length].id);
  };

  const mainToggleOpt = def.toggle?.options.find((o) => o.id === slot.toggle) ?? def.toggle?.options[0];
  const mainTogglePos: 'up' | 'mid' | 'down' = !def.toggle
    ? 'mid'
    : slot.toggle === def.toggle.options[0].id
    ? 'up'
    : slot.toggle === def.toggle.options[def.toggle.options.length - 1].id
    ? 'down'
    : 'mid';

  return (
    <div
      style={{
        background: `linear-gradient(168deg, ${def.bgFrom} 0%, ${def.bgTo} 100%)`,
        borderColor: def.border,
      }}
      className={`relative rounded-[11px] border-2 p-3 shadow-[0_22px_52px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.34)] flex flex-col gap-2.5 overflow-hidden text-white ${
        rotaryKnobs.length >= 5 ? 'w-[286px]' : 'w-[252px]'
      }`}
    >
      {/* Subtle zinc-alloy pattern overlay */}
      <div
        style={getPatternStyle(def.pattern, def.accent)}
        className="pointer-events-none absolute inset-0 opacity-75"
      />
      {/* Recessed corner screws */}
      {['top-1.5 left-1.5', 'top-1.5 right-1.5', 'bottom-1.5 left-1.5', 'bottom-1.5 right-1.5'].map((pos) => (
        <span
          key={pos}
          className={`pointer-events-none absolute ${pos} w-[6px] h-[6px] rounded-full bg-black/55 border border-white/25`}
        />
      ))}

      {/* Header: slot pedal selector + close */}
      <div className="relative z-10 flex items-center gap-1.5">
        <select
          aria-label={`Cambiar pedal en slot ${idx + 1}`}
          value={slot.id}
          onChange={(e) => {
            onSelectPedal(e.target.value as TeiscoPedalId);
            e.currentTarget.blur();
          }}
          className="flex-1 min-w-0 bg-black/45 hover:bg-black/60 text-white font-mono text-[10px] font-bold rounded px-1.5 py-1 border border-white/25 outline-none cursor-pointer"
        >
          <PedalSelectOptions />
        </select>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="p-1 rounded bg-black/40 text-white/85 hover:text-white hover:bg-black/60 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Recessed Boutique Control Plate */}
      <div
        className={`relative z-10 rounded-[7px] border border-white/18 px-2.5 py-2.5 flex flex-col gap-2.5 ${
          def.textColor !== '#FFFFFF' ? 'bg-black/68' : 'bg-black/38'
        }`}
      >
        {/* Title + LED strip */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="font-serif italic font-black text-[12px] tracking-[0.18em] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              XEISCO
            </span>
            <span className="font-mono text-[9px] font-bold tracking-[0.16em] px-1.5 py-0.5 rounded bg-black/40 border border-white/15" style={{ color: def.accent }}>
              {modelName}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {isDist && (
              <span
                title="LED canal MORE (Boost independiente)"
                style={{
                  backgroundColor: moreOn ? '#FACC15' : '#2E250A',
                  boxShadow: moreOn ? '0 0 9px 2px rgba(250,204,21,0.95)' : 'inset 0 1px 2px rgba(0,0,0,0.85)',
                }}
                className="w-[8px] h-[8px] rounded-full border border-black/75"
              />
            )}
            <span
              title={isDist ? 'LED canal DIST' : 'LED principal'}
              style={{
                backgroundColor: (isDist ? distActive : active) ? def.ledColor : '#271414',
                boxShadow: (isDist ? distActive : active) ? `0 0 10px 2px ${def.ledColor}` : 'inset 0 1px 2px rgba(0,0,0,0.85)',
              }}
              className="w-[9.5px] h-[9.5px] rounded-full border border-black/75"
            />
          </div>
        </div>

        {/* Rotary Knobs */}
        <div
          className={`grid gap-y-2.5 gap-x-2 place-items-center py-0.5 ${
            rotaryKnobs.length === 2
              ? 'grid-cols-2'
              : rotaryKnobs.length === 3
              ? 'grid-cols-3'
              : rotaryKnobs.length === 4
              ? 'grid-cols-4'
              : 'grid-cols-3'
          }`}
        >
          {rotaryKnobs.map((k, kIdx) => {
            let subLabel: string | undefined;
            if (isDelay && k.key === 'time') subLabel = `${delayMs} ms`;
            return (
              <div
                key={k.key}
                className={rotaryKnobs.length === 5 && kIdx === 3 ? 'col-start-1' : ''}
              >
                <PedalKnob
                  label={k.label}
                  value={slot.knobs[k.key] ?? k.defaultValue}
                  defaultValue={k.defaultValue}
                  accent={def.accent}
                  size={rotaryKnobs.length <= 2 ? 46 : rotaryKnobs.length >= 5 ? 36 : 40}
                  subLabel={subLabel}
                  dimmed={isDist && k.key === 'more' && !moreOn}
                  onLive={(v) => onLiveKnob(k.key, v)}
                  onCommit={(v) => onCommitKnob(k.key, v)}
                />
              </div>
            );
          })}
          {rotaryKnobs.length === 5 && (
            <div className="text-[7.5px] font-mono tracking-wider text-white/60 text-center leading-tight uppercase whitespace-pre-line">
              {isDelay ? 'BBD\nANALOG' : 'DUAL\nCH'}
            </div>
          )}
        </div>

        {/* Authentic Metallic Toggle Switches */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 border-t border-white/15">
          {def.toggle && mainToggleOpt && (
            <MetalToggle
              label={def.toggle.label}
              valueLabel={mainToggleOpt.label}
              active={slot.toggle !== 'off'}
              position={mainTogglePos}
              accent={def.accent}
              onClick={cycleMainToggle}
            />
          )}
          {isBoost && (
            <MetalToggle
              label="POWER"
              valueLabel={is24v ? '24V' : '9V'}
              active={is24v}
              position={is24v ? 'up' : 'down'}
              accent="#FACC15"
              onClick={() => onCommitKnob('voltage', is24v ? 0 : 1)}
            />
          )}
          {isDist && (
            <MetalToggle
              label="TIGHT"
              valueLabel={tightOn ? 'ON' : 'OFF'}
              active={tightOn}
              position={tightOn ? 'up' : 'down'}
              accent="#E879F9"
              onClick={() => onCommitKnob('tight', tightOn ? 0 : 1)}
            />
          )}
        </div>
      </div>

      {/* Footswitch Area (Dual independent footswitches on Xeisco Distortion) */}
      {isDist ? (
        <div className="relative z-10 grid grid-cols-2 gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              onToggleBypass();
              e.currentTarget.blur();
            }}
            title={distActive ? 'Apagar Distortion' : 'Encender Distortion'}
            className="rounded-[7px] bg-black/38 border border-white/18 py-2 px-2 flex flex-col items-center gap-1.5 hover:bg-black/50 active:scale-[0.98] transition-all cursor-pointer"
          >
            <span className="w-[34px] h-[22px] rounded-full bg-gradient-to-b from-[#F3F4F6] via-[#9CA3AF] to-[#4B5563] border border-black/75 shadow-[0_3px_6px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.85)] flex items-center justify-center">
              <span className="w-[14px] h-[14px] rounded-full border border-black/45 bg-[#D1D5DB]/85" />
            </span>
            <span className="font-mono text-[8px] font-bold tracking-[0.18em] text-white/85 uppercase">
              DIST · {distActive ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              onCommitKnob('moreOn', moreOn ? 0 : 1);
              e.currentTarget.blur();
            }}
            title={moreOn ? 'Apagar boost MORE' : 'Encender boost MORE'}
            className="rounded-[7px] bg-black/38 border border-white/18 py-2 px-2 flex flex-col items-center gap-1.5 hover:bg-black/50 active:scale-[0.98] transition-all cursor-pointer"
          >
            <span className="w-[34px] h-[22px] rounded-full bg-gradient-to-b from-[#FDE047] via-[#CA8A04] to-[#713F12] border border-black/75 shadow-[0_3px_6px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.75)] flex items-center justify-center">
              <span className="w-[14px] h-[14px] rounded-full border border-black/45 bg-[#FEF08A]/85" />
            </span>
            <span className="font-mono text-[8px] font-bold tracking-[0.18em] text-[#FDE047] uppercase">
              MORE · {moreOn ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              onToggleBypass();
              e.currentTarget.blur();
            }}
            title={active ? `Activar bypass en ${def.name}` : `Encender ${def.name}`}
            className="w-[58px] h-[30px] rounded-[7px] bg-gradient-to-b from-[#F3F4F6] via-[#9CA3AF] to-[#4B5563] border border-black/75 shadow-[0_4px_8px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.85)] active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
          >
            <span className="w-[24px] h-[12px] rounded-full border border-black/45 bg-[#D1D5DB]/85" />
          </button>
          <span
            style={{ color: def.textColor }}
            className={`font-mono text-[8px] font-bold tracking-[0.2em] uppercase ${
              def.textColor === '#FFFFFF' ? 'opacity-85 drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]' : 'opacity-90'
            }`}
          >
            {active ? 'ACTIVO' : 'BYPASS'}
          </span>
        </div>
      )}
    </div>
  );
}

interface TeiscoPedalboardProps {
  slots: PedalSlotState[];
  onChange: (next: PedalSlotState[]) => void;
  onLiveChange?: (next: PedalSlotState[], commit: boolean) => void;
}

// Memoized: playing notes re-renders SynthView, but not this panel.
export const TeiscoPedalboard = memo(function TeiscoPedalboard({ slots, onChange, onLiveChange }: TeiscoPedalboardProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openIdx === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenIdx(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenIdx(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openIdx]);

  const updateSlot = (index: number, patch: Partial<PedalSlotState>) => {
    const next = slots.map((s, i) => (i === index ? { ...s, ...patch } : s));
    onChange(next);
  };

  const selectPedal = (index: number, id: TeiscoPedalId) => {
    const next = slots.map((s, i) => (i === index ? createPedalSlot(id, false) : s));
    onChange(next);
  };

  const liveSlotsRef = useRef<PedalSlotState[]>(slots);
  useEffect(() => {
    liveSlotsRef.current = slots;
  }, [slots]);

  const updateKnobLive = (index: number, key: string, value: number) => {
    const next = liveSlotsRef.current.map((s, i) =>
      i === index ? { ...s, knobs: { ...s.knobs, [key]: value } } : s
    );
    liveSlotsRef.current = next;
    if (onLiveChange) onLiveChange(next, false);
    else onChange(next);
  };

  const commitKnob = (index: number, key: string, value: number) => {
    const next = liveSlotsRef.current.map((s, i) =>
      i === index ? { ...s, knobs: { ...s.knobs, [key]: value } } : s
    );
    liveSlotsRef.current = next;
    onLiveChange?.(next, true);
    onChange(next);
  };

  const cycleToggle = (index: number) => {
    const slot = slots[index];
    const def = TEISCO_PEDAL_MAP.get(slot.id);
    if (!def?.toggle) return;
    const opts = def.toggle.options;
    const curIdx = opts.findIndex((o) => o.id === slot.toggle);
    const nextOpt = opts[(curIdx + 1) % opts.length];
    updateSlot(index, { toggle: nextOpt.id });
  };

  return (
    <div ref={rootRef} className="relative shrink-0 flex items-center gap-[3px]">
      {slots.map((slot, idx) => {
        const def = slot.id !== 'none' ? TEISCO_PEDAL_MAP.get(slot.id) : undefined;
        const moreActive = def?.id === 'xeisco-distortion' && (slot.knobs.moreOn ?? 0) >= 0.5;
        const active = Boolean(def && (!slot.bypassed || moreActive));
        const isOpen = openIdx === idx;

        return (
          <div key={idx} className="relative flex items-center gap-[3px]">
            {/* Compact stompbox chip (~94px wide × 28px tall) */}
            {def ? (
              <div
                style={{
                  background: `linear-gradient(145deg, ${def.bgFrom} 0%, ${def.bgTo} 100%)`,
                  borderColor: isOpen ? '#FFFFFF' : active ? def.border : 'rgba(255,255,255,0.2)',
                  opacity: active || isOpen ? 1 : 0.62,
                }}
                className={`relative rounded-[4px] border overflow-hidden shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_4px_rgba(0,0,0,0.45)] flex items-center px-1 gap-1 transition-opacity ${
                  def.size === 'large'
                    ? 'h-[31px] w-[112px] border-[1.5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_3px_6px_rgba(0,0,0,0.55)]'
                    : def.id === 'el-jefe-ps3'
                    ? 'h-[28px] w-[106px]'
                    : 'h-[28px] w-[96px]'
                }`}
              >
                <div
                  style={getPatternStyle(def.pattern, def.accent)}
                  className="pointer-events-none absolute inset-0"
                />
                {/* LED / quick bypass toggle */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateSlot(idx, { bypassed: !slot.bypassed });
                    e.currentTarget.blur();
                  }}
                  title={
                    def.id === 'xeisco-distortion'
                      ? !slot.bypassed
                        ? `Apagar DIST en ${def.name}`
                        : `Encender DIST en ${def.name}`
                      : active
                      ? `Apagar ${def.name}`
                      : `Encender ${def.name}`
                  }
                  aria-label={
                    def.id === 'xeisco-distortion'
                      ? !slot.bypassed
                        ? `Apagar DIST en ${def.name}`
                        : `Encender DIST en ${def.name}`
                      : active
                      ? `Apagar ${def.name}`
                      : `Encender ${def.name}`
                  }
                  className="relative z-10 w-[13px] h-[18px] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span
                    style={{
                      backgroundColor: !slot.bypassed
                        ? def.ledColor
                        : moreActive
                        ? '#FACC15'
                        : '#271414',
                      boxShadow: !slot.bypassed
                        ? `0 0 6px 1px ${def.ledColor}`
                        : moreActive
                        ? '0 0 6px 1px #FACC15'
                        : 'inset 0 1px 1px rgba(0,0,0,0.85)',
                    }}
                    className="w-[7px] h-[7px] rounded-full border border-black/60"
                  />
                </button>
                {/* Open pedal editor */}
                <button
                  type="button"
                  onClick={(e) => {
                    setOpenIdx(isOpen ? null : idx);
                    e.currentTarget.blur();
                  }}
                  title={`Editar ${def.name} (slot ${idx + 1})`}
                  className="relative z-10 flex-1 min-w-0 h-full flex items-center justify-start cursor-pointer"
                >
                  <span
                    style={{ color: def.textColor }}
                    className={`font-mono text-[8.5px] font-bold tracking-tight truncate ${
                      def.textColor === '#FFFFFF' ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]' : ''
                    }`}
                  >
                    {def.shortName}
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  setOpenIdx(isOpen ? null : idx);
                  e.currentTarget.blur();
                }}
                title={`Elegir mini pedal Xeisco para slot ${idx + 1}`}
                className={`w-[88px] h-[28px] rounded-[4px] border border-dashed text-[9px] font-mono inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isOpen
                    ? 'border-[#46B2E8] bg-[#46B2E8]/15 text-[#E8ECF2]'
                    : 'border-[#2E3848] bg-[#0D1014] text-[#7D8898] hover:border-[#46B2E8]/70 hover:text-[#CDD4DE]'
                }`}
              >
                <Plus className="w-2.5 h-2.5" />
                FX {idx + 1}
              </button>
            )}

            {idx < slots.length - 1 && (
              <ChevronRight className="w-2.5 h-2.5 text-[#3B4554] shrink-0" aria-hidden="true" />
            )}

            {/* Floating authentic stompbox popover */}
            {isOpen && (
              <div className="fixed bottom-12 left-1/2 -translate-x-1/2 sm:absolute sm:bottom-full sm:mb-2 z-50">
                {def && def.id === 'el-jefe-ps3' ? (
                  <ElJefePs3Popover
                    slot={slot}
                    idx={idx}
                    active={active}
                    onSelectPedal={(id) => selectPedal(idx, id)}
                    onClose={() => setOpenIdx(null)}
                    onToggleBypass={() => updateSlot(idx, { bypassed: !slot.bypassed })}
                    onModeChange={(mode) => updateSlot(idx, { toggle: mode })}
                    onLiveKnob={(key, value) => updateKnobLive(idx, key, value)}
                    onCommitKnob={(key, value) => commitKnob(idx, key, value)}
                  />
                ) : def && def.size === 'large' ? (
                  <XeiscoLargePopover
                    def={def}
                    slot={slot}
                    idx={idx}
                    active={active}
                    onSelectPedal={(id) => selectPedal(idx, id)}
                    onClose={() => setOpenIdx(null)}
                    onToggleBypass={() => updateSlot(idx, { bypassed: !slot.bypassed })}
                    onToggleChange={(nextToggle) => updateSlot(idx, { toggle: nextToggle })}
                    onLiveKnob={(key, value) => updateKnobLive(idx, key, value)}
                    onCommitKnob={(key, value) => commitKnob(idx, key, value)}
                  />
                ) : def ? (
                  <div
                    style={{
                      background: `linear-gradient(160deg, ${def.bgFrom} 0%, ${def.bgTo} 100%)`,
                      borderColor: def.border,
                    }}
                    className="relative w-[196px] rounded-[10px] border-2 p-3 shadow-[0_18px_42px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.3)] flex flex-col gap-3 overflow-hidden"
                  >
                    <div
                      style={getPatternStyle(def.pattern, def.accent)}
                      className="pointer-events-none absolute inset-0"
                    />

                    {/* Header: selector + close */}
                    <div className="relative z-10 flex items-center gap-1.5">
                      <select
                        aria-label={`Cambiar pedal en slot ${idx + 1}`}
                        value={slot.id}
                        onChange={(e) => {
                          selectPedal(idx, e.target.value as TeiscoPedalId);
                          e.currentTarget.blur();
                        }}
                        className="flex-1 min-w-0 bg-black/40 hover:bg-black/55 text-white font-mono text-[10px] font-bold rounded px-1.5 py-1 border border-white/25 outline-none cursor-pointer"
                      >
                        <PedalSelectOptions />
                      </select>
                      <button
                        type="button"
                        onClick={() => setOpenIdx(null)}
                        aria-label="Cerrar"
                        className="p-1 rounded bg-black/35 text-white/85 hover:text-white hover:bg-black/55 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Knobs grid */}
                    <div className="relative z-10 grid grid-cols-2 gap-y-3 gap-x-2 place-items-center py-1">
                      {def.knobs.map((k) => (
                        <div
                          key={k.key}
                          className={def.knobs.length === 1 || (def.knobs.length === 3 && k.key === def.knobs[2].key) ? 'col-span-2' : ''}
                        >
                          <PedalKnob
                            label={k.label}
                            value={slot.knobs[k.key] ?? k.defaultValue}
                            defaultValue={k.defaultValue}
                            accent={def.accent}
                            size={def.knobs.length === 1 ? 46 : 36}
                            onLive={(v) => updateKnobLive(idx, k.key, v)}
                            onCommit={(v) => commitKnob(idx, k.key, v)}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Optional toggle switch */}
                    {def.toggle && (
                      <div className="relative z-10 flex items-center justify-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            cycleToggle(idx);
                            e.currentTarget.blur();
                          }}
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/40 border border-white/25 hover:bg-black/55 cursor-pointer"
                        >
                          <span className="w-[14px] h-[14px] rounded-full bg-gradient-to-b from-[#E5E7EB] to-[#6B7280] border border-black/60 flex items-center justify-center">
                            <span
                              className="w-[5px] h-[5px] rounded-full bg-[#111827] transition-transform"
                              style={{
                                transform:
                                  slot.toggle === def.toggle.options[0].id
                                    ? 'translateY(-2px)'
                                    : slot.toggle === def.toggle.options[def.toggle.options.length - 1].id
                                    ? 'translateY(2px)'
                                    : 'translateY(0)',
                              }}
                            />
                          </span>
                          <span className="font-mono text-[9.5px] font-bold tracking-wider" style={{ color: def.accent }}>
                            {def.toggle.label}: {def.toggle.options.find((o) => o.id === slot.toggle)?.label ?? slot.toggle}
                          </span>
                        </button>
                      </div>
                    )}

                    {/* Brand + LED + Metallic Footswitch */}
                    <div className="relative z-10 flex flex-col items-center gap-2 pt-1 border-t border-white/15">
                      <div className="w-full flex items-center justify-between">
                        <span className="font-serif italic font-bold text-[11px] tracking-[0.22em] text-white/90">
                          XEISCO
                        </span>
                        <span
                          style={{
                            backgroundColor: active ? def.ledColor : '#271414',
                            boxShadow: active ? `0 0 10px 2px ${def.ledColor}` : 'inset 0 1px 2px rgba(0,0,0,0.85)',
                          }}
                          className="w-[10px] h-[10px] rounded-full border border-black/60"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          updateSlot(idx, { bypassed: !slot.bypassed });
                          e.currentTarget.blur();
                        }}
                        title={active ? 'Activar bypass' : 'Encender pedal'}
                        className="w-[46px] h-[28px] rounded-[6px] bg-gradient-to-b from-[#F3F4F6] via-[#9CA3AF] to-[#4B5563] border border-black/70 shadow-[0_4px_8px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.85)] active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
                      >
                        <span className="w-[20px] h-[10px] rounded-full border border-black/45 bg-[#D1D5DB]/85" />
                      </button>
                      <span className="font-mono text-[8.5px] tracking-widest text-white/80 uppercase">
                        {active ? 'ACTIVO' : 'BYPASS'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="w-[216px] rounded-[8px] border border-[#323D4D] bg-[#14181F] p-2.5 shadow-[0_18px_42px_rgba(0,0,0,0.85)] flex flex-col gap-1.5">
                    <div className="flex items-center justify-between pb-1 border-b border-[#242C38]">
                      <span className="font-mono text-[10px] font-bold text-[#E8ECF2]">Slot {idx + 1} · Xeisco Mini</span>
                      <button
                        type="button"
                        onClick={() => setOpenIdx(null)}
                        aria-label="Cerrar"
                        className="p-0.5 rounded text-[#9AA5B4] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-[290px] overflow-y-auto pr-0.5">
                      <div className="text-[8.5px] font-mono font-bold tracking-wider uppercase text-[#F59E0B] px-1 pt-0.5">
                        Xeisco Pedals (Grandes)
                      </div>
                      {XEISCO_LARGE_PEDALS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={(e) => {
                            selectPedal(idx, p.id);
                            e.currentTarget.blur();
                          }}
                          className="flex items-center gap-2 px-2 py-1.5 rounded border border-white/10 bg-white/[0.03] hover:border-white/35 hover:bg-white/[0.08] text-left cursor-pointer transition-colors"
                        >
                          <span
                            style={{ background: `linear-gradient(135deg, ${p.bgFrom}, ${p.bgTo})`, borderColor: p.border }}
                            className="w-5 h-4 rounded-[3px] border shrink-0 shadow-sm"
                          />
                          <span className="text-[11px] font-mono font-semibold text-[#E8ECF2] truncate">{p.name}</span>
                        </button>
                      ))}
                      <div className="text-[8.5px] font-mono font-bold tracking-wider uppercase text-[#93C5FD] px-1 pt-1.5 border-t border-[#242C38]">
                        Xeisco Mini / Especiales
                      </div>
                      {XEISCO_MINI_PEDALS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={(e) => {
                            selectPedal(idx, p.id);
                            e.currentTarget.blur();
                          }}
                          className="flex items-center gap-2 px-2 py-1.5 rounded border border-transparent hover:border-white/25 hover:bg-white/[0.06] text-left cursor-pointer transition-colors"
                        >
                          <span
                            style={{ background: `linear-gradient(135deg, ${p.bgFrom}, ${p.bgTo})`, borderColor: p.border }}
                            className="w-4 h-4 rounded-[3px] border shrink-0"
                          />
                          <span className="text-[11px] font-mono text-[#E8ECF2] truncate">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
