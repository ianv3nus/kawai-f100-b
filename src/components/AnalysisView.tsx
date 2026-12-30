import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { RAIL_BUDGET } from '../data/kawai100fData';
import { ConfidenceText } from './ConfidenceText';

// Computes magnitude (dB) and phase (deg) of a 4-pole low-pass filter with feedback k
function computeFourPoleResponse(freqHz: number, cutoffHz: number, kFeedback: number) {
  const r = freqHz / Math.max(1, cutoffHz);
  // Single pole H1(j w) = 1 / (1 + j r)
  // H1^4 = 1 / (1 + j r)^4
  const re1 = 1;
  const im1 = r;
  // (1 + jr)^2
  const re2 = re1 * re1 - im1 * im1;
  const im2 = 2 * re1 * im1;
  // (1 + jr)^4
  const re4 = re2 * re2 - im2 * im2;
  const im4 = 2 * re2 * im2;
  // Denominator with positive-resonance feedback k (standard 4-pole denominator: (1+jr)^4 + k)
  const denRe = re4 + kFeedback;
  const denIm = im4;
  const mag = 1 / Math.sqrt(denRe * denRe + denIm * denIm);
  const magDb = Math.max(-60, Math.min(28, 20 * Math.log10(Math.max(1e-5, mag))));
  const phaseDeg = -Math.atan2(denIm, denRe) * (180 / Math.PI);
  return { magDb, phaseDeg };
}

export function AnalysisView() {
  // Gain chain verification (defaults to independent analysis values)
  const [vinVpp, setVinVpp] = useState(8.0);
  const [attenDiv, setAttenDiv] = useState(125);
  const [ladderDiv, setLadderDiv] = useState(4);
  const [opampGain, setOpampGain] = useState(112);

  // Bode / PEAK resonance explorer
  const [cutoffHz, setCutoffHz] = useState(920);
  const [peakNorm, setPeakNorm] = useState(0.0);
  const [showMod470, setShowMod470] = useState(true);

  const vCoreMv = (vinVpp / Math.max(1, attenDiv)) * 1000;
  const vPostLadderMv = vCoreMv / Math.max(0.1, ladderDiv);
  const gTotal = (1 / Math.max(1, attenDiv)) * (1 / Math.max(0.1, ladderDiv)) * opampGain;
  const vOutVpp = vinVpp * gTotal;

  const isExactDossierMatch =
    Math.abs(vinVpp - 8) < 0.01 &&
    Math.abs(attenDiv - 125) < 0.1 &&
    Math.abs(ladderDiv - 4) < 0.01 &&
    Math.abs(opampGain - 112) < 0.1;

  // Build Bode plot paths (log frequency from 16 Hz to 32 kHz)
  const bode = useMemo(() => {
    const fMin = 16;
    const fMax = 32000;
    const width = 760;
    const height = 250;
    const padL = 48;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const toX = (f: number) => padL + ((Math.log10(f) - Math.log10(fMin)) / (Math.log10(fMax) - Math.log10(fMin))) * plotW;
    const toY = (db: number) => padT + ((24 - db) / 84) * plotH; // +24 dB top, -60 dB bottom

    const kFactory = 0.88 + (3.92 - 0.88) * Math.pow(peakNorm, 1.35);
    const kMod470 = 0.12 + (3.92 - 0.12) * Math.pow(peakNorm, 1.35);
    const kIdeal = 0;

    const steps = 140;
    const factoryPts: string[] = [];
    const modPts: string[] = [];
    const idealPts: string[] = [];

    for (let i = 0; i <= steps; i++) {
      const f = fMin * Math.pow(fMax / fMin, i / steps);
      const x = toX(f).toFixed(1);
      const rf = computeFourPoleResponse(f, cutoffHz, kFactory);
      const rm = computeFourPoleResponse(f, cutoffHz, kMod470);
      const ri = computeFourPoleResponse(f, cutoffHz, kIdeal);
      factoryPts.push(`${i === 0 ? 'M' : 'L'}${x},${toY(rf.magDb).toFixed(1)}`);
      modPts.push(`${i === 0 ? 'M' : 'L'}${x},${toY(rm.magDb).toFixed(1)}`);
      idealPts.push(`${i === 0 ? 'M' : 'L'}${x},${toY(ri.magDb).toFixed(1)}`);
    }

    return {
      width,
      height,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      toX,
      toY,
      kFactory,
      kMod470,
      factoryPath: factoryPts.join(' '),
      modPath: modPts.join(' '),
      idealPath: idealPts.join(' '),
      cutoffX: toX(cutoffHz),
      nearOscillation: kFactory >= 3.6,
    };
  }, [cutoffHz, peakNorm]);

  const resetDefaults = () => {
    setVinVpp(8.0);
    setAttenDiv(125);
    setLadderDiv(4);
    setOpampGain(112);
  };

  return (
    <div className="space-y-10">
      <div className="border-b border-[#242C38] pb-4">
        <h1 className="text-2xl font-semibold text-[#E8ECF2]">Verificación cuantitativa, ganancia y resonancia</h1>
        <p className="text-sm text-[#9AA5B4] mt-1">
          Recálculo interactivo de los valores del análisis independiente y modelo analítico de respuesta de cuatro polos en el rango documental de 16 Hz a 32 kHz.
        </p>
      </div>

      {/* 01. Gain Chain Calculator */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-[#E8ECF2]">01. Cadena de ganancia en corte abierto</h2>
          <button
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#323D4D] rounded-md text-[#9AA5B4] hover:text-[#E8ECF2] hover:border-[#D98A2B] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar valores del dossier
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 border border-[#242C38] bg-[#14181F] rounded-lg p-5 space-y-5">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="vin" className="text-[#9AA5B4]">Señal de entrada (VCO)</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">{vinVpp.toFixed(2)} Vpp</span>
              </div>
              <input id="vin" type="range" min={1} max={15} step={0.1} value={vinVpp} onChange={(e) => setVinVpp(Number(e.target.value))} className="w-full synth-slider" />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="atten" className="text-[#9AA5B4]">Atenuación previa (1 / N)</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">1 / {attenDiv}</span>
              </div>
              <input id="atten" type="range" min={20} max={250} step={1} value={attenDiv} onChange={(e) => setAttenDiv(Number(e.target.value))} className="w-full synth-slider" />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="ladder" className="text-[#9AA5B4]">Atenuación del núcleo (1 / M)</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">1 / {ladderDiv.toFixed(1)}</span>
              </div>
              <input id="ladder" type="range" min={1} max={10} step={0.5} value={ladderDiv} onChange={(e) => setLadderDiv(Number(e.target.value))} className="w-full synth-slider" />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="opgain" className="text-[#9AA5B4]">Ganancia IC6 (1/2) µPC1458C</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">×{opampGain}</span>
              </div>
              <input id="opgain" type="range" min={10} max={180} step={1} value={opampGain} onChange={(e) => setOpampGain(Number(e.target.value))} className="w-full synth-slider" />
              <div className="flex items-center gap-3 pt-1 text-[11px] font-mono">
                <button onClick={() => setOpampGain(56)} className="text-[#FBBF24] hover:underline cursor-pointer">
                  Probar 560k / 10k = 56
                </button>
                <button onClick={() => setOpampGain(112)} className="text-[#D98A2B] hover:underline cursor-pointer">
                  Probar análisis indep. = 112
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-[#242C38] bg-[#14181F] rounded-lg p-6 flex flex-col justify-between gap-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="border border-[#242C38] bg-[#0F1318] rounded p-3.5 space-y-1">
                <p className="text-[11px] text-[#9AA5B4]">Entrada al núcleo</p>
                <p className="font-mono text-xl font-semibold text-[#E8ECF2] tabular-nums">{vCoreMv.toFixed(1)}</p>
                <p className="font-mono text-[10px] text-[#6D7888]">mVpp</p>
              </div>
              <div className="border border-[#242C38] bg-[#0F1318] rounded p-3.5 space-y-1">
                <p className="text-[11px] text-[#9AA5B4]">Post-núcleo</p>
                <p className="font-mono text-xl font-semibold text-[#E8ECF2] tabular-nums">{vPostLadderMv.toFixed(1)}</p>
                <p className="font-mono text-[10px] text-[#6D7888]">mVpp</p>
              </div>
              <div className="border border-[#242C38] bg-[#0F1318] rounded p-3.5 space-y-1">
                <p className="text-[11px] text-[#9AA5B4]">Ganancia total</p>
                <p className="font-mono text-xl font-semibold text-[#D98A2B] tabular-nums">{gTotal.toFixed(3)}</p>
                <p className="font-mono text-[10px] text-[#6D7888]">{(20 * Math.log10(Math.max(1e-5, gTotal))).toFixed(2)} dB</p>
              </div>
              <div className="border border-[#242C38] bg-[#0F1318] rounded p-3.5 space-y-1">
                <p className="text-[11px] text-[#9AA5B4]">Salida VCF</p>
                <p className="font-mono text-xl font-semibold text-[#E8ECF2] tabular-nums">{vOutVpp.toFixed(2)}</p>
                <p className="font-mono text-[10px] text-[#6D7888]">Vpp</p>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#242C38] pt-4 text-xs leading-relaxed">
              <p className="font-mono text-[#E8ECF2] tabular-nums">
                Gtotal = (1 / {attenDiv}) × (1 / {ladderDiv.toFixed(1)}) × {opampGain} = {gTotal.toFixed(4)}
              </p>
              {isExactDossierMatch ? (
                <p className="text-[#34D399]">
                  ● Coincide con 0,224. DISC-09 reconciliada: (1/125) × (1/2) × 56 ≡ (1/125) × (1/4) × 112 ≡ 0,224 V/V (con R_f = 560 kΩ y R_in = 10 kΩ, la ganancia diferencial es 56).
                </p>
              ) : (
                <p className="text-[#FBBF24]">
                  ▲ Difiere del valor de referencia (0,224) del análisis independiente en {((gTotal - 0.224) * 100 / 0.224).toFixed(1)}%. No modificar componentes para forzar coincidencia; cotejar contra el esquema original.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 02. Bode Response & PEAK Feedback */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#E8ECF2]">02. Respuesta 4 polos y resonancia residual PEAK</h2>
            <p className="text-xs text-[#9AA5B4] mt-0.5">
              Curva analítica calculada (no medición de fábrica). Eje horizontal logarítmico 16 Hz–32 kHz (especificación documental).
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#9AA5B4] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showMod470}
              onChange={(e) => setShowMod470(e.target.checked)}
              className="accent-[#34D399]"
            />
            Superponer comparación R=470 Ω (mod. no original)
          </label>
        </div>

        <div className="border border-[#242C38] bg-[#14181F] rounded-lg p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="fc" className="text-[#9AA5B4]">Frecuencia de corte (CUT OFF)</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">{Math.round(cutoffHz)} Hz</span>
              </div>
              <input
                id="fc"
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={(Math.log10(cutoffHz) - Math.log10(16)) / (Math.log10(32000) - Math.log10(16))}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setCutoffHz(16 * Math.pow(32000 / 16, t));
                }}
                className="w-full synth-slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="pk" className="text-[#9AA5B4]">Posición PEAK (100 kΩ A)</label>
                <span className="font-mono text-[#E8ECF2] tabular-nums">
                  {Math.round(peakNorm * 100)}% · k orig. = {bode.kFactory.toFixed(2)}
                </span>
              </div>
              <input
                id="pk"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={peakNorm}
                onChange={(e) => setPeakNorm(Number(e.target.value))}
                className="w-full synth-slider"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-[#242C38] bg-[#0D1014] rounded p-3">
            <svg viewBox={`0 0 ${bode.width} ${bode.height}`} className="w-full min-w-[600px] h-auto">
              {/* Grid lines dB */}
              {[24, 12, 0, -12, -24, -36, -48, -60].map((db) => (
                <g key={db}>
                  <line x1={bode.padL} y1={bode.toY(db)} x2={bode.width - bode.padR} y2={bode.toY(db)} stroke={db === 0 ? '#323D4D' : '#1D2430'} strokeWidth="1" />
                  <text x={bode.padL - 8} y={bode.toY(db) + 3.5} textAnchor="end" fill="#6D7888" fontSize="9.5" fontFamily="IBM Plex Mono">
                    {db > 0 ? `+${db}` : db} dB
                  </text>
                </g>
              ))}
              {/* Grid lines Hz */}
              {[20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].map((f) => (
                <g key={f}>
                  <line x1={bode.toX(f)} y1={bode.padT} x2={bode.toX(f)} y2={bode.height - bode.padB} stroke="#1D2430" strokeWidth="1" />
                  <text x={bode.toX(f)} y={bode.height - 14} textAnchor="middle" fill="#6D7888" fontSize="9.5" fontFamily="IBM Plex Mono">
                    {f >= 1000 ? `${f / 1000}k` : f}
                  </text>
                </g>
              ))}

              {/* Cutoff vertical marker */}
              <line x1={bode.cutoffX} y1={bode.padT} x2={bode.cutoffX} y2={bode.height - bode.padB} stroke="#D98A2B" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />

              {/* Curves */}
              <path d={bode.idealPath} fill="none" stroke="#6D7888" strokeWidth="1.5" strokeDasharray="4 4" />
              {showMod470 && (
                <path d={bode.modPath} fill="none" stroke="#34D399" strokeWidth="1.75" />
              )}
              <path d={bode.factoryPath} fill="none" stroke="#D98A2B" strokeWidth="2.4" />
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-5 font-mono">
              <span className="text-[#D98A2B]">— Modelo fábrica (k mín. = 0,88)</span>
              {showMod470 && <span className="text-[#34D399]">— Comparación R=470 Ω (k mín. = 0,12)</span>}
              <span className="text-[#6D7888]">-- 4 polos sin realimentación</span>
            </div>
            <span className={`font-mono ${bode.nearOscillation ? 'text-[#FB7185]' : 'text-[#9AA5B4]'}`}>
              {bode.nearOscillation
                ? 'Umbral de autooscilación alcanzado (k → 4,0)'
                : 'Región estable de filtrado (~24 dB/oct)'}
            </span>
          </div>
        </div>
      </section>

      {/* 03. Rail Budget */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#E8ECF2]">03. Presupuesto de rieles y polarización</h2>
        <div className="overflow-x-auto border border-[#242C38] rounded-lg bg-[#14181F]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#242C38] text-xs font-mono text-[#9AA5B4]">
                <th className="py-3 px-4 font-medium">Riel</th>
                <th className="py-3 px-4 font-medium">Nominal</th>
                <th className="py-3 px-4 font-medium">Cargas confirmadas</th>
                <th className="py-3 px-4 font-medium">Cargas inferidas</th>
                <th className="py-3 px-4 font-medium">Dato faltante</th>
                <th className="py-3 px-4 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242C38] text-xs">
              {RAIL_BUDGET.map((r) => (
                <tr key={r.rail} className="hover:bg-[#1A2029]/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#E8ECF2] whitespace-nowrap">{r.rail}</td>
                  <td className="py-3 px-4 font-mono text-[#D98A2B] tabular-nums whitespace-nowrap">{r.nominalVoltage}</td>
                  <td className="py-3 px-4 text-[#E8ECF2]">{r.confirmedConsumers}</td>
                  <td className="py-3 px-4 text-[#9AA5B4]">{r.inferredConsumers}</td>
                  <td className="py-3 px-4 text-[#9AA5B4]">{r.missingData}</td>
                  <td className="py-3 px-4"><ConfidenceText level={r.confidence} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
