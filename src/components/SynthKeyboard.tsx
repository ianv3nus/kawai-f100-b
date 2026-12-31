import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';

export interface KeyboardKeyDef {
  midi: number;
  label: string;
  isBlack: boolean;
}

export interface SynthKeyboardHandle {
  setActiveNotes: (notes: number[]) => void;
}

interface SynthKeyboardProps {
  keys: readonly KeyboardKeyDef[];
  whiteKeys: readonly KeyboardKeyDef[];
  keyLegendMap: Map<number, { upper?: string; lower?: string }>;
  onKeyPointerDown: (e: React.PointerEvent, midi: number) => void;
  onKeyPointerUp: (e: React.PointerEvent, midi: number) => void;
  onKeyPointerLeave: (e: React.PointerEvent, midi: number) => void;
  handleRef: Ref<SynthKeyboardHandle>;
}

// Owns activeNotes state locally so pressing/releasing notes ONLY re-renders the keyboard,
// never the faceplate, oscilloscope, pedalboard, or RV-4 rack.
export const SynthKeyboard = memo(function SynthKeyboard({
  keys,
  whiteKeys,
  keyLegendMap,
  onKeyPointerDown,
  onKeyPointerUp,
  onKeyPointerLeave,
  handleRef,
}: SynthKeyboardProps) {
  const [activeNotes, setActiveNotes] = useState<number[]>([]);

  useImperativeHandle(
    handleRef,
    () => ({
      setActiveNotes: (next: number[]) => {
        setActiveNotes((prev) => {
          if (prev.length === next.length) {
            let same = true;
            for (let i = 0; i < prev.length; i++) {
              if (prev[i] !== next[i]) {
                same = false;
                break;
              }
            }
            if (same) return prev;
          }
          return next;
        });
      },
    }),
    []
  );

  // Also ensure active key set stays clean if unmounted mid-press
  useEffect(() => () => setActiveNotes([]), []);

  const activeSet = useMemo(() => new Set(activeNotes), [activeNotes]);
  const blackKeys = useMemo(
    () =>
      keys
        .map((k, idx) => {
          if (!k.isBlack) return null;
          const whitesBefore = keys.slice(0, idx).filter((x) => !x.isBlack).length;
          return { key: k, leftPct: (whitesBefore / whiteKeys.length) * 100 };
        })
        .filter((x): x is { key: KeyboardKeyDef; leftPct: number } => x !== null),
    [keys, whiteKeys.length]
  );

  const preventContext = useCallback((e: React.MouseEvent) => e.preventDefault(), []);

  return (
    <div className="relative flex flex-1 select-none bg-[#0A0C0F] touch-none">
      {whiteKeys.map((wk) => {
        const pressed = activeSet.has(wk.midi);
        const legend = keyLegendMap.get(wk.midi);
        return (
          <button
            key={wk.midi}
            type="button"
            onPointerDown={(e) => onKeyPointerDown(e, wk.midi)}
            onPointerUp={(e) => onKeyPointerUp(e, wk.midi)}
            onPointerCancel={(e) => onKeyPointerUp(e, wk.midi)}
            onPointerLeave={(e) => onKeyPointerLeave(e, wk.midi)}
            onLostPointerCapture={(e) => onKeyPointerUp(e, wk.midi)}
            onContextMenu={preventContext}
            className={`flex-1 border-r border-b border-[#8B887D]/70 rounded-b-[3px] flex flex-col items-center justify-end pb-1.5 leading-tight font-mono transition-transform duration-75 cursor-pointer ${
              pressed ? 'kawai-white-key-active text-[#1E2228]' : 'kawai-white-key text-[#5A574E]/85 hover:brightness-[1.03]'
            }`}
          >
            {legend?.upper && <span className="text-[10px] font-bold text-[#1B6E99]">{legend.upper}</span>}
            {legend?.lower && <span className="text-[9.5px] font-semibold text-[#5A574E]/85">{legend.lower}</span>}
          </button>
        );
      })}

      {blackKeys.map(({ key: k, leftPct }) => {
        const pressed = activeSet.has(k.midi);
        const legend = keyLegendMap.get(k.midi);
        return (
          <button
            key={k.midi}
            type="button"
            onPointerDown={(e) => onKeyPointerDown(e, k.midi)}
            onPointerUp={(e) => onKeyPointerUp(e, k.midi)}
            onPointerCancel={(e) => onKeyPointerUp(e, k.midi)}
            onPointerLeave={(e) => onKeyPointerLeave(e, k.midi)}
            onLostPointerCapture={(e) => onKeyPointerUp(e, k.midi)}
            onContextMenu={preventContext}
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
  );
});
