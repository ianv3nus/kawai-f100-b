import { memo, useEffect, useRef, useState } from 'react';
import { Activity, Check, Copy, RotateCcw, Shield, X } from 'lucide-react';
import type {
  AudioDiagnostics,
  DiagEvent,
  Kawai100FEngine,
  ModePerfSummary,
  UiDiagStatus,
} from '../audio/kawai100fEngine';

interface WaveShaperDelayRow {
  stages: number;
  diffSamples: number;
  diffPeak: number;
  diffMs: number;
}

const WS_DELAY_SAMPLE_RATE = 48000;
const WS_DELAY_BUFFER_LEN = 4096;
const WS_DELAY_IMPULSE_AT = 512;
const WS_DELAY_STAGES = [1, 3, 6] as const;

async function measureWaveShaperDelay(): Promise<{ rows: WaveShaperDelayRow[]; sampleRate: number }> {
  const sr = WS_DELAY_SAMPLE_RATE;
  const len = WS_DELAY_BUFFER_LEN;
  const curve = new Float32Array([-1, 1]);

  const run = async (stages: number, oversample: OverSampleType) => {
    const ctx = new OfflineAudioContext(1, len, sr);
    const buf = ctx.createBuffer(1, len, sr);
    buf.getChannelData(0)[WS_DELAY_IMPULSE_AT] = 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    let node: AudioNode = src;
    for (let i = 0; i < stages; i++) {
      const ws = ctx.createWaveShaper();
      ws.curve = curve;
      ws.oversample = oversample;
      node.connect(ws);
      node = ws;
    }
    node.connect(ctx.destination);
    src.start();
    const out = (await ctx.startRendering()).getChannelData(0);
    let peakIdx = 0;
    let peakVal = 0;
    let energy = 0;
    let weighted = 0;
    for (let i = 0; i < len; i++) {
      const s = out[i];
      const a = Math.abs(s);
      const p = s * s;
      if (a > peakVal) {
        peakVal = a;
        peakIdx = i;
      }
      energy += p;
      weighted += i * p;
    }
    return {
      peakIdx,
      centroid: energy > 0 ? weighted / energy : WS_DELAY_IMPULSE_AT,
    };
  };

  const rows: WaveShaperDelayRow[] = [];
  for (const stages of WS_DELAY_STAGES) {
    const noneRes = await run(stages, 'none');
    const twoXRes = await run(stages, '2x');
    const diffSamples = twoXRes.centroid - noneRes.centroid;
    rows.push({
      stages,
      diffSamples,
      diffPeak: twoXRes.peakIdx - noneRes.peakIdx,
      diffMs: (diffSamples / sr) * 1000,
    });
  }
  return { rows, sampleRate: sr };
}

function toDb(lin: number): string {
  if (lin <= 0.00001) return '-∞';
  const db = 20 * Math.log10(lin);
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)}`;
}

function fmtSamples(n: number): string {
  if (n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  return `${Math.round(n / 1000)}k`;
}

function avgClock(m: ModePerfSummary): string {
  if (m.samples === 0) return '—';
  return `${Math.round((m.sumClockRatio / m.samples) * 100)}%`;
}

function getVerdict(diag: AudioDiagnostics): {
  label: string;
  dotColor: string;
  cls: string;
} {
  const isClip = diag.outPeakHold > 1.0 || diag.outClips > 0 || diag.voiceClips > 0 || diag.pedalClips > 0;
  const isAudioCut = diag.audioClockRatio < 0.94 || diag.clockDrops > 0 || diag.gapAnomalies > 0;

  if (isClip && isAudioCut) {
    return { label: 'AMBAS', dotColor: '#EF4444', cls: 'bg-[#DC2626]/25 border-[#EF4444] text-[#FCA5A5]' };
  }
  if (isClip) {
    return { label: 'SATURACIÓN', dotColor: '#EF4444', cls: 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5]' };
  }
  if (isAudioCut) {
    return { label: 'CORTE AUDIO', dotColor: '#F59E0B', cls: 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FCD34D]' };
  }
  return { label: 'OK', dotColor: '#34D399', cls: 'bg-[#34D399]/15 border-[#34D399]/80 text-[#6EE7B7]' };
}

function EventList({
  events,
  emptyText,
  accentCls,
}: {
  events: DiagEvent[];
  emptyText: string;
  accentCls: string;
}) {
  if (events.length === 0) {
    return <div className="px-2 py-1.5 text-[7.5px] text-[#6D7888] text-center">{emptyText}</div>;
  }
  return (
    <>
      {events.map((c, idx) => (
        <div key={`${c.time}-${idx}`} className="px-1.5 py-1 text-[7.5px] leading-snug">
          <div className="flex items-center justify-between gap-1">
            <span className={`font-bold ${accentCls}`}>
              [{c.time}] {c.reason} {c.detail}
            </span>
            <span className="flex items-center gap-0.5">
              <span
                className={`px-1 rounded text-[6.5px] ${
                  c.lightMode ? 'bg-[#34D399]/20 text-[#6EE7B7]' : 'bg-[#46B2E8]/20 text-[#7DD3FC]'
                }`}
              >
                {c.lightMode ? 'LIV' : 'FULL'}
              </span>
              {c.antiClip && (
                <span className="px-1 rounded text-[6.5px] bg-[#A78BFA]/20 text-[#DDD6FE]">AS</span>
              )}
            </span>
          </div>
          <div className="text-[#B6C0CE] break-all">{c.combo}</div>
        </div>
      ))}
    </>
  );
}

// Memoized: playing notes re-renders SynthView, but not this panel.
export const AudioPerfMeter = memo(function AudioPerfMeter({
  engineRef,
  audioOn,
}: {
  engineRef: React.RefObject<Kawai100FEngine | null>;
  audioOn: boolean;
}) {
  // Starts collapsed as a compact inline button inside the bottom bar (never covers any control)
  const [expanded, setExpanded] = useState(false);
  const [logTab, setLogTab] = useState<'audio' | 'ui' | 'clip'>('audio');
  const [lightMode, setLightMode] = useState(false);
  const [antiClip, setAntiClip] = useState(true);
  const [copied, setCopied] = useState(false);
  const [wsMeasuring, setWsMeasuring] = useState(false);
  const [wsResult, setWsResult] = useState<{ rows: WaveShaperDelayRow[]; sampleRate: number } | null>(null);
  const [wsError, setWsError] = useState<string | null>(null);
  const [status, setStatus] = useState<UiDiagStatus>({
    audioRunning: false,
    lightMode: false,
    antiClip: true,
    audioCutCount: 0,
    uiStallCount: 0,
    hasClip: false,
    hasClockDrop: false,
  });
  const [snap, setSnap] = useState<AudioDiagnostics | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const maxFrameRef = useRef(0);

  // When collapsed: zero rAF loop, zero analyser nodes connected, gentle 1s status check only when value changes.
  // When expanded: connect diagnostic taps, 350ms sampling + rAF UI-stall monitor (skips startup/hidden).
  useEffect(() => {
    engineRef.current?.setDiagnosticsEnabled(expanded);
    if (!expanded) {
      const id = window.setInterval(() => {
        const engine = engineRef.current;
        if (!engine) return;
        const next = engine.getUiStatus();
        setStatus((prev) =>
          prev.audioRunning === next.audioRunning &&
          prev.lightMode === next.lightMode &&
          prev.antiClip === next.antiClip &&
          prev.audioCutCount === next.audioCutCount &&
          prev.uiStallCount === next.uiStallCount &&
          prev.hasClip === next.hasClip &&
          prev.hasClockDrop === next.hasClockDrop
            ? prev
            : next
        );
      }, 1000);
      return () => window.clearInterval(id);
    }

    let rafId = 0;
    let lastTs = 0;
    const tickFrame = (ts: number) => {
      if (lastTs > 0 && !document.hidden) {
        const dt = ts - lastTs;
        if (dt < 500) {
          if (dt > maxFrameRef.current) maxFrameRef.current = dt;
          if (dt > 34) engineRef.current?.recordUiStall(dt);
        }
      }
      lastTs = ts;
      rafId = requestAnimationFrame(tickFrame);
    };
    rafId = requestAnimationFrame(tickFrame);

    const sample = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const diag = engine.getDiagnostics();
      setLightMode(diag.rv4LightMode);
      setAntiClip(diag.antiClip);
      setSnap(diag);
      setStatus({
        audioRunning: diag.audioRunning,
        lightMode: diag.rv4LightMode,
        antiClip: diag.antiClip,
        audioCutCount: diag.audioCuts.length,
        uiStallCount: diag.uiStalls.length,
        hasClip: diag.outClips > 0 || diag.outPeakHold > 1.0,
        hasClockDrop: diag.clockDrops > 0 || diag.gapAnomalies > 0,
      });
    };
    sample();
    const timer = window.setInterval(sample, 350);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(timer);
      engineRef.current?.setDiagnosticsEnabled(false);
    };
  }, [engineRef, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const toggleLightMode = () => {
    const next = !lightMode;
    setLightMode(next);
    engineRef.current?.setRv4LightMode(next);
    if (expanded && engineRef.current) setSnap(engineRef.current.getDiagnostics());
  };

  const toggleAntiClip = () => {
    const next = !antiClip;
    setAntiClip(next);
    engineRef.current?.setAntiClip(next);
    if (expanded && engineRef.current) setSnap(engineRef.current.getDiagnostics());
  };

  const handleReset = () => {
    engineRef.current?.resetDiagnostics();
    maxFrameRef.current = 0;
    if (engineRef.current) setSnap(engineRef.current.getDiagnostics());
  };

  const handleMeasureWsDelay = async () => {
    if (wsMeasuring) return;
    setWsMeasuring(true);
    setWsError(null);
    try {
      const res = await measureWaveShaperDelay();
      setWsResult(res);
    } catch (err) {
      setWsError(err instanceof Error ? err.message : 'No se pudo medir');
    } finally {
      setWsMeasuring(false);
    }
  };

  const copyReport = async () => {
    const d = snap;
    if (!d) return;
    const full = d.modeStats.full;
    const light = d.modeStats.light;
    const lines = [
      `DIAG AUDIO · Liviano: ${d.rv4LightMode ? 'ON (impulsos ≤3.5s)' : 'OFF'} | Anti-sat: ${d.antiClip ? 'ON (-6 dB + techo -1 dBFS)' : 'OFF'} | latencyHint: ${d.latencyHint} (base ${d.baseLatencyMs ?? 0} + out ${d.outputLatencyMs ?? 0} ms)`,
      ...(wsResult
        ? [
            `WaveShaper 2x vs none (${WS_DELAY_BUFFER_LEN} m, ${wsResult.sampleRate} Hz): ${wsResult.rows
              .map((r) => `${r.stages}et=${r.diffMs.toFixed(3)}ms (${r.diffSamples.toFixed(2)}m, pico ${r.diffPeak}m)`)
              .join(' | ')}`,
          ]
        : []),
      `Combo activo: ${d.activeCombo}`,
      `Picos hold — Voz: ${toDb(d.voicePeakHold)} dB | Pedales: ${toDb(d.pedalPeakHold)} dB | Salida: ${toDb(d.outPeakHold)} dB | GR máx: ${d.limiterMaxGrDb.toFixed(1)} dB | Clips V/P/S: ${d.voiceClips}/${d.pedalClips}/${d.outClips}`,
      `A/B OFF (Full): reloj ${avgClock(full)} (mín ${full.samples ? Math.round(full.minClockRatio * 100) + '%' : '—'}), cortes audio ${full.audioCuts}, trabas UI ${full.uiStalls}, frame máx ${full.maxFrameMs.toFixed(0)} ms, IR máx ${fmtSamples(full.maxIrSamples)}`,
      `A/B ON  (Liv):  reloj ${avgClock(light)} (mín ${light.samples ? Math.round(light.minClockRatio * 100) + '%' : '—'}), cortes audio ${light.audioCuts}, trabas UI ${light.uiStalls}, frame máx ${light.maxFrameMs.toFixed(0)} ms, IR máx ${fmtSamples(light.maxIrSamples)}`,
      'Cortes de audio:',
      ...(d.audioCuts.length > 0
        ? d.audioCuts.map((c) => `  [${c.time}] ${c.reason} ${c.detail} (${c.lightMode ? 'LIV' : 'FULL'}${c.antiClip ? '+AS' : ''}) -> ${c.combo}`)
        : ['  (sin cortes de audio)']),
      'Trabas de pantalla (UI):',
      ...(d.uiStalls.length > 0
        ? d.uiStalls.map((c) => `  [${c.time}] ${c.reason} ${c.detail} (${c.lightMode ? 'LIV' : 'FULL'}${c.antiClip ? '+AS' : ''}) -> ${c.combo}`)
        : ['  (sin trabas de pantalla)']),
      'Clips de salida:',
      ...(d.clipEvents.length > 0
        ? d.clipEvents.map((c) => `  [${c.time}] ${c.reason} ${c.detail} (${c.lightMode ? 'LIV' : 'FULL'}${c.antiClip ? '+AS' : ''}) -> ${c.combo}`)
        : ['  (sin clips de salida)']),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  };

  const diag = snap;
  const dotColor = !(audioOn || status.audioRunning)
    ? '#4B5563'
    : status.hasClip
    ? '#EF4444'
    : status.hasClockDrop
    ? '#F59E0B'
    : '#34D399';
  const verdict = diag
    ? getVerdict(diag)
    : { label: '—', dotColor: '#6D7888', cls: 'bg-[#1F2733] border-[#394558] text-[#9AA5B4]' };
  const meterPct = (lin: number) => `${Math.min(100, Math.round(lin * 80))}%`;
  const meterColor = (lin: number) => (lin > 1.0 ? '#EF4444' : lin > 0.85 ? '#F59E0B' : '#34D399');

  return (
    <div ref={rootRef} className="relative shrink-0 inline-flex items-center gap-1">
      {/* Compact inline A/B "Anti-saturación" switch */}
      <button
        type="button"
        onClick={(e) => {
          toggleAntiClip();
          e.currentTarget.blur();
        }}
        title="A/B Anti-saturación: -6 dB de margen + limitador pico a -1 dBFS sin ganancia automática (apagado = igual que siempre)"
        className={`inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] font-mono rounded border cursor-pointer whitespace-nowrap transition-colors ${
          antiClip
            ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#DDD6FE] font-semibold'
            : 'bg-[#0D1014] border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2]'
        }`}
      >
        <Shield className={`w-2.5 h-2.5 ${antiClip ? 'text-[#C4B5FD]' : 'text-[#6D7888]'}`} />
        Anti-sat{antiClip ? ' ON' : ''}
      </button>

      {/* Compact inline A/B "Modo liviano" switch */}
      <button
        type="button"
        onClick={(e) => {
          toggleLightMode();
          e.currentTarget.blur();
        }}
        title="A/B Modo liviano: OFF = impulsos originales · ON = RV-4 máx 3,5 s"
        className={`inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] font-mono rounded border cursor-pointer whitespace-nowrap transition-colors ${
          lightMode
            ? 'bg-[#34D399]/20 border-[#34D399] text-[#A7F3D0] font-semibold'
            : 'bg-[#0D1014] border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2]'
        }`}
      >
        <span
          className={`w-[6px] h-[6px] rounded-full ${lightMode ? 'bg-[#34D399]' : 'bg-[#4B5563]'}`}
          aria-hidden="true"
        />
        Liviano{lightMode ? ' ON' : ''}
      </button>

      {/* Collapsed DIAG button */}
      <button
        type="button"
        onClick={(e) => {
          setExpanded((v) => !v);
          e.currentTarget.blur();
        }}
        title="Abrir panel temporal de diagnóstico de audio y trabas de pantalla"
        aria-expanded={expanded}
        className={`inline-flex items-center gap-1 px-1.5 h-[24px] text-[9.5px] font-mono rounded border cursor-pointer whitespace-nowrap transition-colors ${
          expanded
            ? 'bg-[#1D2735] border-[#46B2E8] text-[#E8ECF2]'
            : 'bg-[#0D1014] border-[#242C38] text-[#9AA5B4] hover:text-[#E8ECF2]'
        }`}
      >
        <Activity className="w-2.5 h-2.5 text-[#46B2E8]" />
        <span>Diag</span>
        <span className="w-[6px] h-[6px] rounded-full" style={{ backgroundColor: dotColor }} aria-hidden="true" />
      </button>

      {/* Solid-bg popover (no backdrop-blur to avoid compositor jank!) */}
      {expanded && diag && (
        <div
          className="fixed bottom-11 right-2 sm:absolute sm:bottom-full sm:right-0 sm:mb-2 z-50 w-[320px] max-h-[80vh] overflow-y-auto rounded-[7px] border border-[#323E50] bg-[#0D1117] shadow-[0_18px_42px_rgba(0,0,0,0.88)] font-mono text-[9px] text-[#CDD4DE]"
          aria-label="Diagnóstico temporal de audio"
        >
          <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-[#232B38]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Activity className="w-3 h-3 text-[#46B2E8] shrink-0" />
              <span className="font-bold tracking-wider text-[#E8ECF2] truncate">DIAG AUDIO · TEMP</span>
              <span className={`px-1 py-[1px] rounded-[3px] border text-[7.5px] font-bold ${verdict.cls}`}>
                {audioOn || diag.audioRunning ? verdict.label : 'STANDBY'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={copyReport}
                title="Copiar resumen y registros"
                className="p-0.5 rounded border border-[#2D3746] bg-[#141922] text-[#9AA5B4] hover:text-white cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Resetear máximos, A/B y registros"
                className="p-0.5 rounded border border-[#2D3746] bg-[#141922] text-[#9AA5B4] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Cerrar"
                className="p-0.5 rounded text-[#9AA5B4] hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="px-2.5 py-2 flex flex-col gap-2">
            {/* A/B Switches */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={toggleAntiClip}
                className={`rounded border px-1.5 py-1 text-left cursor-pointer ${
                  antiClip
                    ? 'border-[#A78BFA] bg-[#A78BFA]/15 text-[#EDE9FE]'
                    : 'border-[#232C3A] bg-[#121720] text-[#9AA5B4] hover:text-white'
                }`}
              >
                <div className="font-bold text-[8px]">Anti-sat: {antiClip ? 'ON' : 'OFF'}</div>
                <div className="text-[7px] opacity-80">-6 dB · techo -1 dBFS</div>
              </button>
              <button
                type="button"
                onClick={toggleLightMode}
                className={`rounded border px-1.5 py-1 text-left cursor-pointer ${
                  lightMode
                    ? 'border-[#34D399] bg-[#34D399]/15 text-[#D1FAE5]'
                    : 'border-[#232C3A] bg-[#121720] text-[#9AA5B4] hover:text-white'
                }`}
              >
                <div className="font-bold text-[8px]">Liviano: {lightMode ? 'ON' : 'OFF'}</div>
                <div className="text-[7px] opacity-80">IR ≤3.5s · SPLIT mono</div>
              </button>
            </div>

            {/* latencyHint A/B Selector (default is 'interactive') */}
            <div className="flex items-center justify-between gap-1.5 rounded border border-[#232C3A] bg-[#121720] px-1.5 py-1">
              <div className="min-w-0">
                <div className="font-bold text-[7.5px] text-[#E8ECF2]">Latencia (A/B)</div>
                <div className="text-[7px] text-[#8B97A8] tabular-nums">
                  {diag.baseLatencyMs !== null || diag.outputLatencyMs !== null
                    ? `base ${diag.baseLatencyMs ?? 0} + out ${diag.outputLatencyMs ?? 0} ms`
                    : 'sin audio activo'}
                </div>
              </div>
              <div className="inline-flex items-center gap-0.5 shrink-0">
                {(['interactive', 'balanced', 'playback'] as AudioContextLatencyCategory[]).map((hint) => (
                  <button
                    key={hint}
                    type="button"
                    onClick={() => {
                      engineRef.current?.setLatencyHint(hint).then(() => {
                        if (engineRef.current) setSnap(engineRef.current.getDiagnostics());
                      });
                    }}
                    className={`px-1.5 py-0.5 rounded text-[7px] font-bold border cursor-pointer ${
                      diag.latencyHint === hint
                        ? 'bg-[#46B2E8]/25 border-[#46B2E8] text-[#E0F2FE]'
                        : 'bg-[#0D1014] border-[#2C3645] text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    {hint === 'interactive' ? 'Int' : hint === 'balanced' ? 'Bal' : 'Play'}
                  </button>
                ))}
              </div>
            </div>

            {/* Offline WaveShaper 2x vs none delay probe */}
            <div className="flex flex-col gap-1 rounded border border-[#232C3A] bg-[#121720] px-1.5 py-1">
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="font-bold text-[7.5px] text-[#E8ECF2]">WaveShaper 2x vs none</div>
                  <div className="text-[7px] text-[#8B97A8] tabular-nums">
                    buffer {WS_DELAY_BUFFER_LEN} · {WS_DELAY_SAMPLE_RATE / 1000} kHz
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleMeasureWsDelay}
                  disabled={wsMeasuring}
                  className={`px-2 py-0.5 rounded text-[7.5px] font-bold border shrink-0 cursor-pointer transition-colors ${
                    wsMeasuring
                      ? 'bg-[#1D2735] border-[#394558] text-[#8B97A8] cursor-wait'
                      : 'bg-[#46B2E8]/20 border-[#46B2E8] text-[#E0F2FE] hover:bg-[#46B2E8]/30'
                  }`}
                >
                  {wsMeasuring ? 'Midiendo...' : 'Medir demora'}
                </button>
              </div>
              {wsError && <div className="text-[7px] text-[#FCA5A5]">{wsError}</div>}
              {wsResult && (
                <div className="rounded border border-[#1E2633] bg-[#0B0E14] px-1.5 py-1 text-[7.5px] tabular-nums">
                  <div className="grid grid-cols-[54px_1fr_1fr] gap-1 text-[#7D8898] border-b border-[#1E2633] pb-0.5 mb-0.5">
                    <span>Serie</span>
                    <span className="text-right">Demora</span>
                    <span className="text-right">Muestras</span>
                  </div>
                  {wsResult.rows.map((r) => (
                    <div key={r.stages} className="grid grid-cols-[54px_1fr_1fr] gap-1">
                      <span className="text-[#8B97A8]">
                        {r.stages} {r.stages === 1 ? 'etapa' : 'etapas'}
                      </span>
                      <span className="text-right text-[#E8ECF2] font-bold">
                        {r.diffMs >= 0 ? '+' : ''}
                        {r.diffMs.toFixed(3)} ms
                      </span>
                      <span className="text-right text-[#9AA5B4]">
                        {r.diffSamples >= 0 ? '+' : ''}
                        {r.diffSamples.toFixed(2)} (p {r.diffPeak >= 0 ? '+' : ''}
                        {r.diffPeak})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Stage Peaks */}
            <div className="flex flex-col gap-1">
              {[
                { label: 'Voz', val: diag.voicePeak, hold: diag.voicePeakHold },
                { label: 'Pedales', val: diag.pedalPeak, hold: diag.pedalPeakHold },
                { label: 'Sal L', val: diag.outPeakL, hold: diag.outPeakHold },
                { label: 'Sal R', val: diag.outPeakR, hold: diag.outPeakHold },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-[44px_1fr_44px] items-center gap-1">
                  <span className="text-[8px] text-[#8B97A8]">{row.label}</span>
                  <div className="h-[5px] bg-[#171C24] rounded-full overflow-hidden border border-[#262F3D]">
                    <div
                      className="h-full"
                      style={{ width: meterPct(row.val), backgroundColor: meterColor(row.val) }}
                    />
                  </div>
                  <span
                    className={`text-right text-[8px] tabular-nums ${
                      row.hold > 1.0 ? 'text-[#FCA5A5] font-bold' : ''
                    }`}
                  >
                    {toDb(row.hold)} dB
                  </span>
                </div>
              ))}
            </div>

            {/* Live Counters */}
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[7.5px] tabular-nums text-[#9AA5B4]">
              <span>
                Clips V/P/S:{' '}
                <strong className={diag.outClips + diag.voiceClips + diag.pedalClips > 0 ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'}>
                  {diag.voiceClips}/{diag.pedalClips}/{diag.outClips}
                </strong>
              </span>
              <span className="text-right">
                Lim GR:{' '}
                <strong className={diag.antiClip && diag.limiterMaxGrDb < -0.1 ? 'text-[#C4B5FD]' : 'text-[#E8ECF2]'}>
                  {diag.antiClip ? `${diag.limiterGrDb.toFixed(1)} (máx ${diag.limiterMaxGrDb.toFixed(1)}) dB` : 'OFF'}
                </strong>
              </span>
              <span>
                IR activas: <strong className="text-[#E8ECF2]">{fmtSamples(diag.rv4TotalIrSamples)}</strong>
              </span>
              <span className="text-right">
                Frame UI máx: <strong className={maxFrameRef.current > 34 ? 'text-[#FCD34D]' : 'text-[#E8ECF2]'}>{maxFrameRef.current.toFixed(0)} ms</strong>
              </span>
            </div>

            {/* A/B Load Comparison */}
            <div className="rounded border border-[#232C3A] bg-[#0B0E14] p-1.5">
              <div className="grid grid-cols-[74px_1fr_1fr] gap-1 text-[7.5px] text-[#7D8898] border-b border-[#1E2633] pb-0.5 mb-0.5">
                <span>A/B Carga</span>
                <span className={!lightMode ? 'text-[#46B2E8] font-bold' : ''}>OFF (Full)</span>
                <span className={lightMode ? 'text-[#34D399] font-bold' : ''}>ON (≤3.5s)</span>
              </div>
              <div className="grid grid-cols-[74px_1fr_1fr] gap-1 text-[7.5px] tabular-nums">
                <span className="text-[#8B97A8]">Reloj prom</span>
                <span>{avgClock(diag.modeStats.full)}</span>
                <span>{avgClock(diag.modeStats.light)}</span>

                <span className="text-[#8B97A8]">Cortes audio</span>
                <span className={diag.modeStats.full.audioCuts > 0 ? 'text-[#FCD34D] font-bold' : ''}>{diag.modeStats.full.audioCuts}</span>
                <span className={diag.modeStats.light.audioCuts > 0 ? 'text-[#FCD34D] font-bold' : ''}>{diag.modeStats.light.audioCuts}</span>

                <span className="text-[#8B97A8]">Trabas UI</span>
                <span className={diag.modeStats.full.uiStalls > 0 ? 'text-[#7DD3FC] font-bold' : ''}>{diag.modeStats.full.uiStalls}</span>
                <span className={diag.modeStats.light.uiStalls > 0 ? 'text-[#7DD3FC] font-bold' : ''}>{diag.modeStats.light.uiStalls}</span>

                <span className="text-[#8B97A8]">IR máx</span>
                <span>{fmtSamples(diag.modeStats.full.maxIrSamples)}</span>
                <span>{fmtSamples(diag.modeStats.light.maxIrSamples)}</span>
              </div>
            </div>

            {/* Active combo */}
            <div className="text-[7.5px] text-[#9AA5B4] bg-[#11161F] border border-[#202938] rounded px-1.5 py-1 truncate" title={diag.activeCombo}>
              Activo: <span className="text-[#E8ECF2]">{diag.activeCombo}</span>
            </div>

            {/* Separated Logs Tabs: Audio Cuts vs UI Stalls vs Clips */}
            <div className="flex flex-col gap-1">
              <div className="grid grid-cols-3 gap-1 text-[7.5px]">
                <button
                  type="button"
                  onClick={() => setLogTab('audio')}
                  className={`py-0.5 rounded border cursor-pointer ${
                    logTab === 'audio'
                      ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#FCD34D] font-bold'
                      : 'bg-[#11161F] border-[#202938] text-[#8B97A8] hover:text-white'
                  }`}
                >
                  Cortes audio ({diag.audioCuts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogTab('ui')}
                  className={`py-0.5 rounded border cursor-pointer ${
                    logTab === 'ui'
                      ? 'bg-[#46B2E8]/20 border-[#46B2E8] text-[#7DD3FC] font-bold'
                      : 'bg-[#11161F] border-[#202938] text-[#8B97A8] hover:text-white'
                  }`}
                >
                  Trabas UI ({diag.uiStalls.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogTab('clip')}
                  className={`py-0.5 rounded border cursor-pointer ${
                    logTab === 'clip'
                      ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5] font-bold'
                      : 'bg-[#11161F] border-[#202938] text-[#8B97A8] hover:text-white'
                  }`}
                >
                  Clips ({diag.clipEvents.length})
                </button>
              </div>
              <div className="max-h-[108px] overflow-y-auto rounded border border-[#202938] bg-[#080B10] divide-y divide-[#171E29]">
                {logTab === 'audio' && (
                  <EventList
                    events={diag.audioCuts}
                    emptyText="Sin cortes de audio registrados"
                    accentCls="text-[#FCD34D]"
                  />
                )}
                {logTab === 'ui' && (
                  <EventList
                    events={diag.uiStalls}
                    emptyText="Sin trabas de pantalla registradas"
                    accentCls="text-[#7DD3FC]"
                  />
                )}
                {logTab === 'clip' && (
                  <EventList
                    events={diag.clipEvents}
                    emptyText="Sin clips de salida registrados"
                    accentCls="text-[#FCA5A5]"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
