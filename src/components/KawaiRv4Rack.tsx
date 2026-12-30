import { memo, useEffect, useRef, useState } from 'react';
import { Power, RotateCcw } from 'lucide-react';
import {
  DEFAULT_RV4_STATE,
  RV4_ALGORITHMS,
  RV4_ALGORITHM_GROUPS,
  RV4_ALGORITHM_MAP,
  RV4_FACTORY_PROGRAMS,
  RV4_ROUTING_OPTIONS,
  applyRv4Program,
  cloneRv4State,
  formatRv4Param,
  type Rv4AlgorithmId,
  type Rv4RoutingMode,
  type Rv4SectionState,
  type Rv4State,
} from '../audio/kawaiRv4';

function Rv4Knob({
  label,
  value,
  defaultValue,
  displayText,
  formatValue,
  accent = '#46B2E8',
  size = 26,
  disabled = false,
  onLive,
  onCommit,
  onInspect,
}: {
  label: string;
  value: number;
  defaultValue: number;
  displayText: string;
  formatValue?: (val: number) => string;
  accent?: string;
  size?: number;
  disabled?: boolean;
  onLive: (next: number) => void;
  onCommit: (next: number) => void;
  onInspect?: (text: string) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const valRef = useRef(value);
  const dragRef = useRef<{ startY: number; startVal: number; moved: boolean } | null>(null);
  const rafRef = useRef<number | null>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fmt = (v: number) => (formatValue ? formatValue(v) : displayText);

  useEffect(() => {
    if (!dragRef.current) {
      valRef.current = value;
      if (btnRef.current) {
        btnRef.current.style.transform = `rotate(${-135 + value * 270}deg)`;
        btnRef.current.title = `${label}: ${displayText} (arrastrar vertical, rueda o doble clic)`;
      }
    }
  }, [displayText, label, value]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const applyDom = (next: number) => {
    valRef.current = next;
    const text = fmt(next);
    if (btnRef.current) {
      btnRef.current.style.transform = `rotate(${-135 + next * 270}deg)`;
      btnRef.current.title = `${label}: ${text} (arrastrar vertical, rueda o doble clic)`;
    }
    onInspect?.(`${label}: ${text}`);
  };

  const scheduleLive = () => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      onLive(valRef.current);
    });
  };

  const angle = -135 + value * 270;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: valRef.current, moved: false };
    onInspect?.(`${label}: ${fmt(valRef.current)}`);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current || disabled) return;
    const dy = dragRef.current.startY - e.clientY;
    const next = Math.max(0, Math.min(1, dragRef.current.startVal + dy / 100));
    dragRef.current.moved = true;
    applyDom(next);
    scheduleLive();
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
    if (disabled) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.03 : -0.03;
    const next = Math.max(0, Math.min(1, valRef.current + delta));
    applyDom(next);
    scheduleLive();
    if (wheelTimerRef.current !== null) clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = setTimeout(() => {
      wheelTimerRef.current = null;
      onCommit(valRef.current);
    }, 180);
  };

  return (
    <div className={`flex flex-col items-center gap-[2px] select-none ${disabled ? 'opacity-45' : ''}`}>
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => {
          if (disabled) return;
          applyDom(defaultValue);
          onCommit(defaultValue);
          onInspect?.(`${label}: reset`);
        }}
        onWheel={onWheel}
        onMouseEnter={() => onInspect?.(`${label}: ${fmt(valRef.current)}`)}
        title={`${label}: ${displayText} (arrastrar vertical, rueda o doble clic)`}
        style={{
          width: size,
          height: size,
          background: 'radial-gradient(circle at 30% 25%, #4A515C 0%, #1C2026 58%, #0B0D10 100%)',
          transform: `rotate(${angle}deg)`,
        }}
        className="relative rounded-full border border-[#5B6472]/80 shadow-[0_2px_5px_rgba(0,0,0,0.82)] cursor-ns-resize touch-none disabled:cursor-not-allowed"
      >
        <span
          style={{ backgroundColor: disabled ? '#6D7888' : accent }}
          className="absolute top-[2px] left-1/2 -translate-x-1/2 w-[2px] h-[6px] rounded-full"
        />
      </button>
      <span className="font-mono text-[7px] font-semibold tracking-wider text-[#B6C0CE] leading-none uppercase whitespace-nowrap">
        {label}
      </span>
    </div>
  );
}

interface KawaiRv4RackProps {
  state: Rv4State;
  onChange: (next: Rv4State) => void;
  onLiveChange?: (next: Rv4State, commit: boolean) => void;
}

// Memoized: playing notes re-renders SynthView, but not this panel.
export const KawaiRv4Rack = memo(function KawaiRv4Rack({ state, onChange, onLiveChange }: KawaiRv4RackProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const lcdNoteRef = useRef<HTMLDivElement | null>(null);
  const liveStateRef = useRef<Rv4State>(state);

  useEffect(() => {
    liveStateRef.current = state;
  }, [state]);

  const setLcdNote = (text: string) => {
    if (lcdNoteRef.current) lcdNoteRef.current.textContent = text;
  };

  const section = state.sections[selectedIdx];
  const algDef = RV4_ALGORITHM_MAP.get(section.algorithm) ?? RV4_ALGORITHMS[0];
  const prog = RV4_FACTORY_PROGRAMS.find((p) => p.id === state.programId);
  const routingDef = RV4_ROUTING_OPTIONS.find((r) => r.id === state.routing) ?? RV4_ROUTING_OPTIONS[0];

  const updateSection = (idx: number, patch: Partial<Rv4SectionState>) => {
    const nextSections = state.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)) as Rv4State['sections'];
    onChange({ ...state, programId: 'custom', sections: nextSections });
  };

  const selectAlgorithm = (idx: number, alg: Rv4AlgorithmId) => {
    const nextSections = state.sections.map((s, i) => {
      if (i !== idx) return s;
      const eqReset = alg === 'EQ' && s.algorithm !== 'EQ' ? { time: 0.5, param2: 0.5, hiDamp: 0.5, mix: 1.0 } : {};
      return { ...s, ...eqReset, algorithm: alg, bypassed: alg === 'OFF' };
    }) as Rv4State['sections'];
    onChange({
      ...state,
      poweredOn: alg !== 'OFF' ? true : state.poweredOn,
      programId: 'custom',
      sections: nextSections,
    });
    const name = RV4_ALGORITHM_MAP.get(alg)?.shortName ?? alg;
    setLcdNote(`FX${idx + 1} → ${name}`);
  };

  const cycleRouting = () => {
    const cur = RV4_ROUTING_OPTIONS.findIndex((r) => r.id === state.routing);
    const next = RV4_ROUTING_OPTIONS[(cur + 1) % RV4_ROUTING_OPTIONS.length];
    onChange({ ...state, routing: next.id as Rv4RoutingMode });
    setLcdNote(`ROUTE: ${next.diagram}`);
  };

  const selectProgram = (id: string) => {
    const found = RV4_FACTORY_PROGRAMS.find((p) => p.id === id);
    if (!found) return;
    const next = applyRv4Program(state, found);
    // Automatically enable RV-4 when selecting a non-init program so user hears it right away
    next.poweredOn = found.id !== 'init';
    onChange(next);
    setLcdNote(`${found.num} ${found.name}`);
  };

  const resetAll = () => {
    onChange(cloneRv4State(DEFAULT_RV4_STATE));
    setSelectedIdx(0);
    setLcdNote('BYPASS INIT');
  };

  const pushSecParamLive = (key: keyof Rv4SectionState, val: number) => {
    const cur = liveStateRef.current;
    const nextSections = cur.sections.map((s, i) =>
      i === selectedIdx ? { ...s, [key]: val } : s
    ) as Rv4State['sections'];
    const next: Rv4State = { ...cur, programId: 'custom', sections: nextSections };
    liveStateRef.current = next;
    if (onLiveChange) onLiveChange(next, false);
    else onChange(next);
  };

  const commitSecParam = (key: keyof Rv4SectionState, val: number) => {
    const cur = liveStateRef.current;
    const nextSections = cur.sections.map((s, i) =>
      i === selectedIdx ? { ...s, [key]: val } : s
    ) as Rv4State['sections'];
    const next: Rv4State = { ...cur, programId: 'custom', sections: nextSections };
    liveStateRef.current = next;
    onLiveChange?.(next, true);
    onChange(next);
    setLcdNote(`${key.toUpperCase()}: ${formatRv4Param(algDef, key, val)}`);
  };

  const pushTopParamLive = (key: 'masterMix' | 'outputLevel', val: number) => {
    const next: Rv4State = { ...liveStateRef.current, [key]: val };
    liveStateRef.current = next;
    if (onLiveChange) onLiveChange(next, false);
    else onChange(next);
  };

  const commitTopParam = (key: 'masterMix' | 'outputLevel', val: number) => {
    const next: Rv4State = { ...liveStateRef.current, [key]: val };
    liveStateRef.current = next;
    onLiveChange?.(next, true);
    onChange(next);
    setLcdNote(`${key === 'masterMix' ? 'MSTR MIX' : 'OUT LVL'}: ${Math.round(val * 100)}%`);
  };

  const lcdLine1 = state.poweredOn
    ? `${prog ? `${prog.num} ${prog.name}` : 'USER EDIT'}`
    : 'BYPASS (OFF)';
  const lcdLine2 = `FX${selectedIdx + 1}:${algDef.shortName} · ${routingDef.diagram}`;
  const lcdLine3 = `MIX ${Math.round(state.masterMix * 100)}% · ST OUT`;

  return (
    <aside
      aria-label="Procesador estéreo Hawai RV-4"
      className="shrink-0 w-[166px] xl:w-[178px] h-full min-h-0 flex flex-col justify-between rounded-[6px] border border-[#2E3642] bg-gradient-to-b from-[#232830] via-[#171A20] to-[#101217] shadow-[0_18px_40px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden"
    >
      {/* Top Rack Rail + Screws + Brand Header */}
      <div className="shrink-0 px-2 pt-1.5 pb-1.5 border-b border-[#2A313D] bg-[#1C2027]/90">
        <div className="flex items-center justify-between mb-1">
          <span className="w-2 h-2 rounded-full bg-[#0C0E11] border border-[#4A5260] shadow-inner" />
          <span className="font-mono text-[6.5px] tracking-[0.2em] text-[#7A8698]">4CH STEREO DSP</span>
          <span className="w-2 h-2 rounded-full bg-[#0C0E11] border border-[#4A5260] shadow-inner" />
        </div>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <span className="border border-[#D5DCE6] px-1 py-[1px] font-serif text-[8.5px] font-bold tracking-[0.12em] text-[#F1F4F8] leading-none">
              HAWAI
            </span>
            <span className="font-display italic font-bold text-[13px] tracking-tight text-[#46B2E8] leading-none">
              RV-4
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              onChange({ ...state, poweredOn: !state.poweredOn });
              setLcdNote(!state.poweredOn ? 'RV-4 ON' : 'RV-4 BYPASS');
              e.currentTarget.blur();
            }}
            title={state.poweredOn ? 'Apagar RV-4 (bypass total)' : 'Encender RV-4'}
            className={`inline-flex items-center gap-1 px-1.5 py-[2px] rounded-[3px] border text-[7.5px] font-mono font-bold cursor-pointer transition-colors ${
              state.poweredOn
                ? 'bg-[#34D399]/20 border-[#34D399] text-[#A7F3D0]'
                : 'bg-[#0D1014] border-[#384150] text-[#7D8898] hover:text-[#CDD4DE]'
            }`}
          >
            <Power className="w-2.5 h-2.5" />
            {state.poweredOn ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Scrollable Inner Controls (fits without scroll on standard 1080p/900p desktop) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-1.5 flex flex-col gap-1.5">
        {/* Classic Backlit 1990s Dot-Matrix LCD */}
        <div
          className={`rounded-[3px] border px-1.5 py-1 font-mono leading-tight transition-colors ${
            state.poweredOn
              ? 'border-[#3B6B56] bg-gradient-to-b from-[#173324] to-[#0E2218] text-[#7EF7B6] shadow-[inset_0_0_10px_rgba(52,211,153,0.18)]'
              : 'border-[#2B323D] bg-[#0B0D10] text-[#5B6675]'
          }`}
        >
          <div className="text-[9px] font-bold tracking-wide truncate">{lcdLine1}</div>
          <div className="text-[7.5px] opacity-90 truncate mt-[1px]">{lcdLine2}</div>
          <div ref={lcdNoteRef} className="text-[7px] opacity-75 truncate mt-[1px]">{lcdLine3}</div>
        </div>

        {/* Factory Programs Selector */}
        <div className="flex flex-col gap-[2px]">
          <div className="flex items-center justify-between text-[7px] font-mono text-[#7D8898] tracking-wider">
            <span>PROGRAM</span>
            <span>18-BIT ST</span>
          </div>
          <select
            aria-label="Programa de fábrica Hawai RV-4"
            value={prog ? prog.id : 'custom'}
            title={
              prog
                ? `${prog.num} · ${prog.name}${prog.structure ? ` (${prog.structure})` : ''}${prog.remarks ? ` — ${prog.remarks}` : ''}`
                : 'Programa editado por el usuario'
            }
            onChange={(e) => {
              if (e.target.value !== 'custom') selectProgram(e.target.value);
              e.currentTarget.blur();
            }}
            className="w-full h-[21px] bg-[#0D1014] border border-[#2D3746] hover:border-[#46B2E8] text-[#E8ECF2] font-mono text-[8.5px] rounded-[3px] px-1 outline-none cursor-pointer"
          >
            {!prog && <option value="custom" className="bg-[#14181F]">USER · Editado</option>}
            {RV4_FACTORY_PROGRAMS.filter((p) => p.id === 'init').map((p) => (
              <option key={p.id} value={p.id} className="bg-[#14181F]">
                {p.num} · {p.name}
              </option>
            ))}
            <optgroup label="Efecto único ×4 · Sec. 1 activa (P00–P18)" className="bg-[#14181F] text-[#9AA5B4]">
              {RV4_FACTORY_PROGRAMS.slice(1, 20).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  title={p.structure ? `${p.structure}${p.remarks ? ` — ${p.remarks}` : ''}` : undefined}
                  className="bg-[#14181F] text-[#E8ECF2]"
                >
                  {p.num} · {p.name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Multi-efectos en serie (P19–P42)" className="bg-[#14181F] text-[#7EF7B6]">
              {RV4_FACTORY_PROGRAMS.slice(20, 44).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  title={p.structure ? `${p.structure}${p.remarks ? ` — ${p.remarks}` : ''}` : undefined}
                  className="bg-[#14181F] text-[#E8ECF2]"
                >
                  {p.num} · {p.name} ({p.structure})
                </option>
              ))}
            </optgroup>
            <optgroup label="Pares estéreo 2×2 (P43–P49)" className="bg-[#14181F] text-[#46B2E8]">
              {RV4_FACTORY_PROGRAMS.slice(44).map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  title={p.structure ? `${p.structure}${p.remarks ? ` — ${p.remarks}` : ''}` : undefined}
                  className="bg-[#14181F] text-[#E8ECF2]"
                >
                  {p.num} · {p.name} ({p.structure})
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* 4 Independent Stereo DSP Sections (FX 1–4) */}
        <div className="flex flex-col gap-[3px]">
          <div className="flex items-center justify-between text-[7px] font-mono text-[#7D8898] tracking-wider">
            <span>SECTIONS</span>
            <button
              type="button"
              onClick={(e) => {
                cycleRouting();
                e.currentTarget.blur();
              }}
              title="Cambiar ruteo interno entre las 4 secciones"
              className="px-1 py-[0.5px] rounded-[2px] bg-[#0D1014] border border-[#2F3949] hover:border-[#46B2E8] text-[#46B2E8] text-[6.5px] font-bold cursor-pointer"
            >
              {routingDef.label}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-[3px]">
            {state.sections.map((sec, idx) => {
              const def = RV4_ALGORITHM_MAP.get(sec.algorithm) ?? RV4_ALGORITHMS[0];
              const isSelected = selectedIdx === idx;
              const isActive = state.poweredOn && sec.algorithm !== 'OFF' && !sec.bypassed;
              return (
                <div
                  key={idx}
                  className={`flex items-center gap-1 rounded-[3px] border px-1 py-[3px] transition-colors ${
                    isSelected
                      ? 'bg-[#1F2733] border-[#46B2E8]'
                      : 'bg-[#0E1116] border-[#262E3A] hover:border-[#394558]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      const nextBypass = !sec.bypassed;
                      updateSection(idx, { bypassed: nextBypass });
                      setSelectedIdx(idx);
                      setLcdNote(`FX${idx + 1} ${nextBypass ? 'BYPASS' : 'ON'}`);
                      e.currentTarget.blur();
                    }}
                    title={isActive ? `Apagar FX ${idx + 1}` : `Activar FX ${idx + 1}`}
                    aria-label={isActive ? `Apagar FX ${idx + 1}` : `Activar FX ${idx + 1}`}
                    className="w-[12px] h-[12px] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <span
                      className={`w-[6.5px] h-[6.5px] rounded-full border border-black/60 ${
                        isActive
                          ? 'bg-[#34D399] shadow-[0_0_6px_1px_rgba(52,211,153,0.75)]'
                          : sec.algorithm !== 'OFF' && !sec.bypassed
                          ? 'bg-[#F59E0B]/60'
                          : 'bg-[#252A33]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      setSelectedIdx(idx);
                      setLcdNote(`EDIT FX${idx + 1}: ${def.shortName}`);
                      e.currentTarget.blur();
                    }}
                    className="flex-1 min-w-0 flex items-center justify-between gap-1 text-left cursor-pointer"
                  >
                    <span className="font-mono text-[8px] font-bold text-[#CDD4DE]">FX{idx + 1}</span>
                    <span className={`font-mono text-[7.5px] truncate ${isActive ? 'text-[#7EF7B6]' : 'text-[#6D7888]'}`}>
                      {def.shortName}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Section Algorithm Selector */}
        <div className="flex flex-col gap-[2px] pt-0.5 border-t border-[#242B36]">
          <span className="text-[7px] font-mono text-[#7D8898] tracking-wider">
            FX{selectedIdx + 1} · ALGORITHM (19)
          </span>
          <select
            aria-label={`Algoritmo FX ${selectedIdx + 1}`}
            value={section.algorithm}
            onChange={(e) => {
              selectAlgorithm(selectedIdx, e.target.value as Rv4AlgorithmId);
              e.currentTarget.blur();
            }}
            className="w-full h-[21px] bg-[#0D1014] border border-[#2D3746] hover:border-[#46B2E8] text-[#E8ECF2] font-mono text-[8.5px] rounded-[3px] px-1 outline-none cursor-pointer"
          >
            {RV4_ALGORITHMS.filter((a) => a.id === 'OFF').map((a) => (
              <option key={a.id} value={a.id} className="bg-[#14181F]">
                {a.name}
              </option>
            ))}
            {RV4_ALGORITHM_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label} className="bg-[#14181F] text-[#9AA5B4]">
                {g.items.map((a) => (
                  <option key={a.id} value={a.id} className="bg-[#14181F] text-[#E8ECF2]">
                    {a.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* 2×4 Authentic Parameter Knobs */}
        <div className="grid grid-cols-2 gap-x-1 gap-y-2 place-items-center py-1 px-0.5 rounded-[4px] bg-[#0C0E12]/75 border border-[#222934]">
          <Rv4Knob
            label={algDef.timeLabel}
            value={section.time}
            defaultValue={section.algorithm === 'EQ' ? 0.5 : 0.45}
            displayText={formatRv4Param(algDef, 'time', section.time)}
            formatValue={(v) => formatRv4Param(algDef, 'time', v)}
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('time', v)}
            onCommit={(v) => commitSecParam('time', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label={algDef.param2Label}
            value={section.param2}
            defaultValue={section.algorithm === 'EQ' ? 0.5 : 0.2}
            displayText={formatRv4Param(algDef, 'param2', section.param2)}
            formatValue={(v) => formatRv4Param(algDef, 'param2', v)}
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('param2', v)}
            onCommit={(v) => commitSecParam('param2', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label={algDef.dampLabel}
            value={section.hiDamp}
            defaultValue={section.algorithm === 'EQ' ? 0.5 : 0.45}
            displayText={formatRv4Param(algDef, 'hiDamp', section.hiDamp)}
            formatValue={(v) => formatRv4Param(algDef, 'hiDamp', v)}
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('hiDamp', v)}
            onCommit={(v) => commitSecParam('hiDamp', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="MIX"
            value={section.mix}
            defaultValue={0.35}
            displayText={formatRv4Param(algDef, 'mix', section.mix)}
            formatValue={(v) => formatRv4Param(algDef, 'mix', v)}
            accent="#34D399"
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('mix', v)}
            onCommit={(v) => commitSecParam('mix', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="LPF"
            value={section.lpf}
            defaultValue={0.78}
            displayText={formatRv4Param(algDef, 'lpf', section.lpf)}
            formatValue={(v) => formatRv4Param(algDef, 'lpf', v)}
            accent="#F59E0B"
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('lpf', v)}
            onCommit={(v) => commitSecParam('lpf', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="HPF"
            value={section.hpf}
            defaultValue={0.08}
            displayText={formatRv4Param(algDef, 'hpf', section.hpf)}
            formatValue={(v) => formatRv4Param(algDef, 'hpf', v)}
            accent="#F59E0B"
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('hpf', v)}
            onCommit={(v) => commitSecParam('hpf', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="WIDTH"
            value={section.width}
            defaultValue={0.75}
            displayText={formatRv4Param(algDef, 'width', section.width)}
            formatValue={(v) => formatRv4Param(algDef, 'width', v)}
            accent="#A78BFA"
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('width', v)}
            onCommit={(v) => commitSecParam('width', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="LEVEL"
            value={section.level}
            defaultValue={0.8}
            displayText={formatRv4Param(algDef, 'level', section.level)}
            formatValue={(v) => formatRv4Param(algDef, 'level', v)}
            accent="#E8ECF2"
            disabled={section.algorithm === 'OFF'}
            onLive={(v) => pushSecParamLive('level', v)}
            onCommit={(v) => commitSecParam('level', v)}
            onInspect={setLcdNote}
          />
        </div>
      </div>

      {/* Bottom Master Strip + Rack Rail */}
      <div className="shrink-0 px-2 pt-1.5 pb-1.5 border-t border-[#2A313D] bg-[#161920]/95 flex flex-col gap-1">
        <div className="flex items-center justify-around gap-1">
          <Rv4Knob
            label="DRY/WET"
            value={state.masterMix}
            defaultValue={1.0}
            displayText={`${Math.round(state.masterMix * 100)}%`}
            formatValue={(v) => `${Math.round(v * 100)}%`}
            accent="#34D399"
            size={23}
            onLive={(v) => pushTopParamLive('masterMix', v)}
            onCommit={(v) => commitTopParam('masterMix', v)}
            onInspect={setLcdNote}
          />
          <Rv4Knob
            label="OUT"
            value={state.outputLevel}
            defaultValue={0.88}
            displayText={`${Math.round(state.outputLevel * 100)}%`}
            formatValue={(v) => `${Math.round(v * 100)}%`}
            accent="#E8ECF2"
            size={23}
            onLive={(v) => pushTopParamLive('outputLevel', v)}
            onCommit={(v) => commitTopParam('outputLevel', v)}
            onInspect={setLcdNote}
          />
        </div>

        <div className="flex items-center justify-between gap-1 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              const nextPad = state.inputPad === 'inst' ? 'line' : 'inst';
              onChange({ ...state, inputPad: nextPad });
              setLcdNote(nextPad === 'line' ? 'IN: +4 dBm' : 'IN: -10 dBV');
              e.currentTarget.blur();
            }}
            title="Sensibilidad de entrada (+4 dBm línea / -10 dBV instrumento)"
            className="px-1.5 py-[2px] rounded-[2px] bg-[#0D1014] border border-[#2D3746] text-[7px] font-mono text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
          >
            {state.inputPad === 'line' ? '+4dB' : '-10dB'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              resetAll();
              e.currentTarget.blur();
            }}
            title="Resetear RV-4 a Bypass"
            className="inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-[2px] bg-[#0D1014] border border-[#2D3746] text-[7px] font-mono text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
          >
            <RotateCcw className="w-2 h-2" />
            INIT
          </button>

          <span className="w-2 h-2 rounded-full bg-[#0C0E11] border border-[#4A5260] shadow-inner" />
        </div>
      </div>
    </aside>
  );
});
