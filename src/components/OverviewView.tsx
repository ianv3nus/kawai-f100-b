import { useState } from 'react';
import { ExternalLink, ArrowRight } from 'lucide-react';
import {
  EVIDENCE_CLASSIFICATION,
  EVIDENCE_SOURCES,
  SEMICONDUCTOR_SPECS,
  TERMINAL_MATRIX,
  DISCREPANCIES,
  type EvidenceCategory,
  type SemiconductorSpec,
} from '../data/kawai100fData';
import { ConfidenceText } from './ConfidenceText';

interface OverviewViewProps {
  onNavigate: (tab: 'esquema' | 'netlist' | 'calculos' | 'sintetizador') => void;
}

function PackagePinoutSvg({ spec }: { spec: SemiconductorSpec }) {
  if (spec.packageName === 'PDIP-8') {
    return (
      <svg viewBox="0 0 320 148" className="w-full max-w-[320px] h-auto" role="img" aria-label={`Pinout ${spec.model}`}>
        <rect x="64" y="28" width="192" height="92" rx="4" fill="#0F1318" stroke="#3B4758" strokeWidth="1.5" />
        <path d="M64 62 A12 12 0 0 1 64 86" fill="#0D1014" stroke="#3B4758" strokeWidth="1.5" />
        <text x="160" y="70" textAnchor="middle" fill="#E8ECF2" fontSize="13" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
          {spec.model}
        </text>
        <text x="160" y="88" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          PDIP-8 · vista superior
        </text>
        {/* Bottom pins 1..4 */}
        {[0, 1, 2, 3].map((i) => {
          const x = 94 + i * 44;
          const pin = spec.pins[i];
          return (
            <g key={pin.number}>
              <line x1={x} y1="120" x2={x} y2="132" stroke="#D98A2B" strokeWidth="2" />
              <text x={x} y="144" textAnchor="middle" fill="#E8ECF2" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                {pin.number}:{pin.name}
              </text>
            </g>
          );
        })}
        {/* Top pins 8..5 */}
        {[0, 1, 2, 3].map((i) => {
          const x = 94 + i * 44;
          const pin = spec.pins[7 - i];
          return (
            <g key={pin.number}>
              <line x1={x} y1="16" x2={x} y2="28" stroke={pin.number === 8 ? '#34D399' : '#D98A2B'} strokeWidth="2" />
              <text x={x} y="11" textAnchor="middle" fill="#E8ECF2" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
                {pin.number}:{pin.name}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  if (spec.packageName === 'SIP-5') {
    return (
      <svg viewBox="0 0 320 140" className="w-full max-w-[320px] h-auto" role="img" aria-label={`Pinout ${spec.model}`}>
        <rect x="44" y="18" width="232" height="62" rx="4" fill="#0F1318" stroke="#3B4758" strokeWidth="1.5" />
        <text x="160" y="45" textAnchor="middle" fill="#E8ECF2" fontSize="14" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
          {spec.model}
        </text>
        <text x="160" y="64" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          SIP-5 · vista frontal (marca visible)
        </text>
        {spec.pins.map((pin, idx) => {
          const x = 76 + idx * 42;
          return (
            <g key={pin.number}>
              <line x1={x} y1="80" x2={x} y2="108" stroke={pin.number === 3 ? '#34D399' : '#D98A2B'} strokeWidth="2.5" />
              <circle cx={x} cy="108" r="3" fill={pin.number === 3 ? '#34D399' : '#D98A2B'} />
              <text x={x} y="126" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
                {pin.number}:{pin.name}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 300 140" className="w-full max-w-[280px] h-auto" role="img" aria-label={`Pinout ${spec.model}`}>
      <path d="M90 76 L90 36 Q150 6 210 36 L210 76 Z" fill="#0F1318" stroke="#3B4758" strokeWidth="1.5" />
      <text x="150" y="50" textAnchor="middle" fill="#E8ECF2" fontSize="13" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
        {spec.model}
      </text>
      <text x="150" y="66" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono, monospace">
        {spec.packageName} · cara plana
      </text>
      {spec.pins.map((pin, idx) => {
        const x = 108 + idx * 42;
        return (
          <g key={pin.number}>
            <line x1={x} y1="76" x2={x} y2="108" stroke="#D98A2B" strokeWidth="2.5" />
            <circle cx={x} cy="108" r="3" fill="#D98A2B" />
            <text x={x} y="127" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontFamily="IBM Plex Mono, monospace" fontWeight="600">
              {pin.number}:{pin.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const [evidenceFilter, setEvidenceFilter] = useState<'ALL' | EvidenceCategory>('ALL');
  const [selectedSemiId, setSelectedSemiId] = useState<string>(SEMICONDUCTOR_SPECS[0].id);

  const confirmedCount = TERMINAL_MATRIX.filter((t) => t.confidence === 'CONFIRMADO').length;
  const inferredCount = TERMINAL_MATRIX.filter((t) => t.confidence === 'INFERIDO').length;
  const illegibleCount = TERMINAL_MATRIX.filter((t) => t.confidence === 'ILEGIBLE').length;
  const openDiscrepancies = DISCREPANCIES.filter((d) => d.status === 'Abierta').length;

  const filteredEvidence =
    evidenceFilter === 'ALL'
      ? EVIDENCE_CLASSIFICATION
      : EVIDENCE_CLASSIFICATION.filter((row) => row.group === evidenceFilter);

  const selectedSemi = SEMICONDUCTOR_SPECS.find((s) => s.id === selectedSemiId) ?? SEMICONDUCTOR_SPECS[0];

  return (
    <div className="space-y-12">
      {/* Hero section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-2">
        <div className="lg:col-span-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="font-mono text-xs text-[#D98A2B] tracking-wide">
              Hawai 100F / Xeisco S-100F · Reconstrucción VCF y banco de validación DSP
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight leading-[1.12] text-[#E8ECF2] max-w-3xl">
              Reconstrucción eléctrica del VCF original antes de emularlo en DSP
            </h1>
            <p className="text-[15px] leading-relaxed text-[#9AA5B4] max-w-2xl">
              Integra el dossier técnico previo, el esquema del Service Manual, el contraste con el Xeisco S-100F,
              datasheets de semiconductores y el análisis independiente de ganancia. Separa datos confirmados,
              inferencias y nodos ilegibles sin sustituir el circuito por un ladder genérico.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => onNavigate('esquema')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md bg-[#D98A2B] text-[#0D1014] hover:bg-[#EEA449] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Explorar esquema y nodos
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate('sintetizador')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-md border border-[#323D4D] bg-[#14181F] text-[#E8ECF2] hover:border-[#D98A2B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Probar banco sintetizador
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 border border-[#242C38] bg-[#14181F] rounded-lg p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#E8ECF2]">Ruta funcional documentada</h2>
            <p className="text-xs text-[#9AA5B4]">Fuente: Owner’s Manual Hawai 100F</p>
          </div>
          <div className="space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#242C38] pb-2">
              <span className="text-[#9AA5B4]">Entrada exclusiva</span>
              <span className="text-[#E8ECF2]">VCO / NOISE / AUDIO IN</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#242C38] pb-2">
              <span className="text-[#9AA5B4]">Núcleo VCF</span>
              <span className="text-[#D98A2B]">4 polos · ≈24 dB/oct</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#242C38] pb-2">
              <span className="text-[#9AA5B4]">Etapa de ganancia</span>
              <span className="text-[#E8ECF2]">VCA → HPF → Volumen</span>
            </div>
            <div className="flex items-center justify-between border-b border-[#242C38] pb-2">
              <span className="text-[#9AA5B4]">Rango documental</span>
              <span className="text-[#E8ECF2] tabular-nums">16 Hz – 32 kHz*</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#9AA5B4]">Excluidos del original</span>
              <span className="text-[#FB7185]">Kenton · R=470 Ω</span>
            </div>
          </div>
          <p className="text-[11px] text-[#6D7888]">
            *Especificación promocional/documental; no tratada como curva medida.
          </p>
        </div>
      </section>

      {/* 4-column quantitative status strip below the hero split */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-[#242C38] bg-[#14181F] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#242C38]">
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#9AA5B4]">Terminales confirmados</p>
          <p className="font-mono text-2xl font-semibold text-[#34D399] tabular-nums">
            {confirmedCount}{' '}
            <span className="text-xs text-[#6D7888]">/ {TERMINAL_MATRIX.length}</span>
          </p>
          <p className="text-[11px] text-[#6D7888]">Verificados en SM págs. 4–5</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#9AA5B4]">Terminales inferidos</p>
          <p className="font-mono text-2xl font-semibold text-[#E8ECF2] tabular-nums">
            {inferredCount}{' '}
            <span className="text-xs text-[#6D7888]">pendientes</span>
          </p>
          <p className="text-[11px] text-[#6D7888]">Cotejados contra plano original</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#9AA5B4]">Ilegibles / abiertas</p>
          <p className="font-mono text-2xl font-semibold text-[#34D399] tabular-nums">
            {illegibleCount}{' '}
            <span className="text-xs text-[#6D7888]">· {openDiscrepancies} disc. abiertas</span>
          </p>
          <p className="text-[11px] text-[#6D7888]">Todas resueltas en PDF oficial</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#9AA5B4]">Ganancia global (reconciliada)</p>
          <p className="font-mono text-2xl font-semibold text-[#E8ECF2] tabular-nums">
            0,224{' '}
            <span className="text-xs text-[#6D7888]">V/V</span>
          </p>
          <p className="text-[11px] text-[#6D7888] font-mono tabular-nums">(1/125) × (1/2) × 56</p>
        </div>
      </section>

      {/* 01. Evidence Classification A-E */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#242C38] pb-4">
          <div>
            <h2 className="text-xl font-semibold text-[#E8ECF2]">01. Integración de la investigación previa (A–E)</h2>
            <p className="text-sm text-[#9AA5B4] mt-1">
              Separación estricta entre lo confirmado en fábrica, datasheets, cálculos secundarios e hipótesis abiertas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14181F] border border-[#242C38] rounded-md" role="tablist" aria-label="Filtrar evidencia">
            {(['ALL', 'A', 'B', 'C', 'D', 'E'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setEvidenceFilter(cat)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  evidenceFilter === cat
                    ? 'bg-[#D98A2B] text-[#0D1014]'
                    : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
                }`}
              >
                {cat === 'ALL' ? 'Todas' : `Grupo ${cat}`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-[#242C38] rounded-lg bg-[#14181F]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#242C38] text-xs font-mono text-[#9AA5B4]">
                <th className="py-3 px-4 font-medium">Grupo</th>
                <th className="py-3 px-4 font-medium">Elemento</th>
                <th className="py-3 px-4 font-medium">Valor / hecho documentado</th>
                <th className="py-3 px-4 font-medium">Fuente</th>
                <th className="py-3 px-4 font-medium">Observación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242C38] text-sm">
              {filteredEvidence.map((row) => (
                <tr key={`${row.group}-${row.item}`} className="hover:bg-[#1A2029]/70 transition-colors">
                  <td className="py-3.5 px-4 font-mono text-xs text-[#D98A2B] whitespace-nowrap align-top">
                    {row.group}. {row.groupLabel}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#E8ECF2] align-top">{row.item}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#E8ECF2] align-top">{row.valueOrFact}</td>
                  <td className="py-3.5 px-4 text-xs text-[#9AA5B4] whitespace-nowrap align-top">{row.source}</td>
                  <td className="py-3.5 px-4 text-xs text-[#9AA5B4] align-top max-w-sm">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 02. Semiconductor Datasheets & Pinouts */}
      <section className="space-y-5">
        <div className="border-b border-[#242C38] pb-4">
          <h2 className="text-xl font-semibold text-[#E8ECF2]">02. Datasheets y pinouts físicos verificados</h2>
          <p className="text-sm text-[#9AA5B4] mt-1">
            No se deduce ningún terminal por la forma del símbolo gráfico. Revisá especialmente el orden D–S–G del 2SK44D y la alimentación ±15 V del µPC1458C.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 flex flex-col border border-[#242C38] bg-[#14181F] rounded-lg divide-y divide-[#242C38]">
            {SEMICONDUCTOR_SPECS.map((semi) => {
              const active = semi.id === selectedSemi.id;
              return (
                <button
                  key={semi.id}
                  onClick={() => setSelectedSemiId(semi.id)}
                  className={`text-left px-4 py-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                    active ? 'bg-[#1D2430]' : 'hover:bg-[#191F28]'
                  }`}
                >
                  <div>
                    <div className={`font-mono text-sm font-semibold ${active ? 'text-[#D98A2B]' : 'text-[#E8ECF2]'}`}>
                      {semi.model}
                    </div>
                    <div className="text-xs text-[#9AA5B4] mt-0.5">{semi.type} · {semi.packageName}</div>
                  </div>
                  <ConfidenceText level={semi.status} />
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 border border-[#242C38] bg-[#14181F] rounded-lg p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#242C38] pb-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="font-mono text-xl font-semibold text-[#E8ECF2]">{selectedSemi.model}</h3>
                  <ConfidenceText level={selectedSemi.status} />
                </div>
                <p className="text-sm text-[#9AA5B4]">
                  {selectedSemi.type} · {selectedSemi.manufacturerRef} · Encapsulado {selectedSemi.packageName}
                </p>
                <p className="text-xs text-[#D98A2B] pt-1">{selectedSemi.vcfUsage}</p>
              </div>
              <div className="flex justify-center sm:justify-end">
                <PackagePinoutSvg spec={selectedSemi} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <h4 className="text-xs font-mono text-[#9AA5B4]">Asignación de pines</h4>
                <p className="text-xs text-[#6D7888]">{selectedSemi.pinOrderLabel}</p>
                <div className="divide-y divide-[#242C38] border border-[#242C38] rounded bg-[#0F1318]">
                  {selectedSemi.pins.map((pin) => (
                    <div key={pin.number} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono font-semibold text-[#E8ECF2] tabular-nums">
                        Pin {pin.number} · {pin.name}
                      </span>
                      <span className="text-[#9AA5B4]">{pin.role}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2.5">
                  <h4 className="text-xs font-mono text-[#9AA5B4]">Parámetros clave (datasheet)</h4>
                  <div className="divide-y divide-[#242C38] border border-[#242C38] rounded bg-[#0F1318]">
                    {selectedSemi.ratings.map((r) => (
                      <div key={r.label} className="flex items-center justify-between px-3 py-2 text-xs">
                        <span className="text-[#9AA5B4]">{r.label}</span>
                        <span className="font-mono text-[#E8ECF2] tabular-nums">{r.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5 pt-1 text-xs">
                  <p className="font-medium text-[#FBBF24]">Advertencia de reconstrucción</p>
                  <p className="text-[#9AA5B4] leading-relaxed">{selectedSemi.cautionNote}</p>
                  {selectedSemi.equivalentNote && (
                    <p className="text-[#6D7888] pt-1">Referencia cruzada: {selectedSemi.equivalentNote}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 03. Hierarchy of sources */}
      <section className="space-y-5">
        <div className="border-b border-[#242C38] pb-4">
          <h2 className="text-xl font-semibold text-[#E8ECF2]">03. Fuentes y jerarquía de evidencia</h2>
          <p className="text-sm text-[#9AA5B4] mt-1">
            Orden estricto de prevalencia: esquema original, manuales, contraste físico/alternativo, datasheets, análisis independiente y fuentes secundarias.
          </p>
        </div>

        <div className="divide-y divide-[#242C38] border border-[#242C38] rounded-lg bg-[#14181F]">
          {EVIDENCE_SOURCES.map((src) => (
            <div key={src.id} className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-start">
              <div className="md:col-span-4 space-y-1">
                <div className="text-xs font-mono text-[#9AA5B4]">
                  Nivel {src.hierarchyRank} · {src.category}
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#E8ECF2] hover:text-[#D98A2B] transition-colors"
                >
                  {src.title}
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#6D7888]" />
                </a>
                <p className="text-xs text-[#6D7888]">{src.pagesOrRegion}</p>
              </div>
              <p className="md:col-span-4 text-xs text-[#9AA5B4] leading-relaxed">{src.scope}</p>
              <p className="md:col-span-4 text-xs text-[#9AA5B4] leading-relaxed">{src.reliabilityNote}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
