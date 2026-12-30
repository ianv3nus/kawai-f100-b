import { useState } from 'react';
import { NODE_MAP, TERMINAL_MATRIX, type ConfidenceLevel } from '../data/kawai100fData';
import { ConfidenceText } from './ConfidenceText';

type LayerId = 'general' | 'nucleo' | 'peak' | 'control' | 'alimentacion';

interface InspectorElement {
  id: string;
  title: string;
  subtitle: string;
  confidence: ConfidenceLevel;
  nodes: string[];
  description: string;
  pending?: string;
}

const INSPECTOR_DATA: Record<string, InspectorElement> = {
  'blk-source': {
    id: 'blk-source',
    title: 'Selector exclusivo de fuente',
    subtitle: 'VCO / NOISE / AUDIO INPUT',
    confidence: 'CONFIRMADO',
    nodes: ['N004'],
    description: 'El Owner’s Manual establece selección exclusiva entre las tres fuentes: no se modelan como mezcla simultánea.',
  },
  'blk-atten': {
    id: 'blk-atten',
    title: 'Divisor de entrada y acoplo AC',
    subtitle: '1 kΩ serie · 1 kΩ a GND · 10 µF (− arriba / + abajo)',
    confidence: 'CONFIRMADO',
    nodes: ['N004', 'N005', 'N000'],
    description: 'Verificado en SM pág. 5: la entrada exclusiva atraviesa 1 kΩ serie, divisor 1 kΩ a GND y electrolítico de 10 µF (+ hacia base B1 de 2SC1583 a +5,49 V, − hacia entrada).',
  },
  'blk-core': {
    id: 'blk-core',
    title: 'Núcleo VCF de 4 etapas + buffers FET',
    subtitle: '8×2SC536G (NPN) · 4×0,22 µF · 220 Ω + 4×150 Ω + 1 kΩ · 2×2SK44D',
    confidence: 'CONFIRMADO',
    nodes: ['N005', 'N006', 'N007', 'N008', 'N009', 'N010', 'N011', 'N012'],
    description: 'Confirmado en SM págs. 4–5: cuatro pares verticales NPN 2SC536G (sin 2SA564R), colectores superiores directos a +10 V y 4 condensadores polarizados de 0,22 µF con polaridad alternada.',
  },
  'blk-fet1': {
    id: 'blk-fet1',
    title: 'Buffer FET lateral 1 (W-J1)',
    subtitle: '2SK44D (D-S-G) · D=+15 V · R_S=56 kΩ',
    confidence: 'CONFIRMADO',
    nodes: ['N012', 'N001', 'N013'],
    description: 'Confirmado en SM pág. 5: Drain a +15 V, Gate a la columna izquierda de etapa 4, Source con carga de 56 kΩ a GND y resistor de 10 kΩ hacia pin 2 (−IN A) de IC6.',
  },
  'blk-fet2': {
    id: 'blk-fet2',
    title: 'Buffer FET lateral 2 (W-J2)',
    subtitle: '2SK44D (D-S-G) · D=+15 V · R_S=56 kΩ',
    confidence: 'CONFIRMADO',
    nodes: ['N011', 'N001', 'N014'],
    description: 'Confirmado en SM pág. 5: Drain a +15 V, Gate a la columna derecha de etapa 4, Source con carga de 56 kΩ a GND y resistor de 10 kΩ hacia pin 3 (+IN A) de IC6.',
  },
  'blk-diff': {
    id: 'blk-diff',
    title: 'Par diferencial 2SC1583 y conversor CV (2×2SC536G)',
    subtitle: 'SIP-5 (C1-B1-E-B2-C2) · 470 Ω×3 · 100 µF (+ arriba) · 1,8 kΩ +3300 PPM',
    confidence: 'CONFIRMADO',
    nodes: ['N007', 'N015', 'N016', 'N020', 'N002'],
    description: 'Hallazgo clave SM pág. 5: 2SC1583 es el par diferencial de entrada en la base del ladder (B1=audio, B2=PEAK, pin 3=E por 470 Ω al colector de Q_cv2). El conversor exponencial inferior usa 2×2SC536G con 150 kΩ a +10 V, 390 kΩ a −15 V y tempco 1,8 kΩ (+3300 PPM) a GND.',
  },
  'blk-ic6': {
    id: 'blk-ic6',
    title: 'Etapa operacional IC6 (1/2) µPC1458C',
    subtitle: 'PDIP-8 · Pines 1, 2, 3, 4 (−15 V), 8 (+15 V) · G_diff = 56',
    confidence: 'CONFIRMADO',
    nodes: ['N017', 'N018', 'N019', 'N001', 'N002'],
    description: 'Amplificador diferencial con 10 kΩ / 560 kΩ (pin 2↔1 = 560 kΩ, pin 3↔GND = 560 kΩ). Alimentación partida ±15 V. DISC-09 cerrada: (1/125) × (1/2) × 56 ≡ (1/125) × (1/4) × 112 = 0,224 V/V.',
  },
  'blk-peak': {
    id: 'blk-peak',
    title: 'Lazo de realimentación PEAK (reóstato serie)',
    subtitle: 'IC6 pin 1 → 100 kΩ(A) [sin GND] → 10 µF (− der / + izq) → B2',
    confidence: 'CONFIRMADO',
    nodes: ['N019', 'N021', 'N006', 'N015'],
    description: 'Confirmado en SM pág. 5: PEAK 100K(A) es un reóstato de 2 terminales en serie (cursor unido al lado de entrada, SIN terminal a GND). Esto explica la resonancia residual al mínimo (100 kΩ frente a 470 Ω a N_BIAS). La resistencia horizontal de 150 Ω pertenece al divisor de polarización, no a PEAK.',
  },
  'blk-cv': {
    id: 'blk-cv',
    title: 'CUT OFF y matriz de suma CV en N020',
    subtitle: 'ADJ 47k 1% · CUT OFF 82k 1% · LFO 82k · ENV I 100k · EXP 82k',
    confidence: 'CONFIRMADO',
    nodes: ['N020', 'N022', 'N003'],
    description: 'Confirmado en SM pág. 5: los 5 canales convergen en N020 (base de Q_cv1). La resistencia de 560 kΩ y el potenciómetro ENV pertenecen a la modulación del VCO, no al bloque VCF.',
  },
  'blk-vca-hpf': {
    id: 'blk-vca-hpf',
    title: 'VCA → HPF → Volumen → Salidas',
    subtitle: 'Orden oficial del Owner’s Manual y SM pág. 5',
    confidence: 'CONFIRMADO',
    nodes: ['N019', 'N000'],
    description: 'Tras el VCF (N019) la señal atraviesa el VCA (controlado por ENV II + Gain inicial), luego un filtro pasa-altos manual (HPF) y finalmente el volumen maestro.',
  },
  'blk-psu': {
    id: 'blk-psu',
    title: 'Rieles de alimentación (±15 V, +10 V, GND)',
    subtitle: 'Asignación completa verificada en SM pág. 5',
    confidence: 'CONFIRMADO',
    nodes: ['N001', 'N002', 'N003', 'N000'],
    description: '+15 V alimenta IC6 pin 8 y drains de 2SK44D; −15 V alimenta IC6 pin 4 y 390 kΩ de N020; +10 V alimenta tope del ladder, divisor 220 Ω + 4×150 Ω + 1 kΩ, colector de Q_cv1 (150 kΩ) y extremo caliente de CUT OFF.',
  },
};

const LAYERS: { id: LayerId; label: string }[] = [
  { id: 'general', label: 'Señal general' },
  { id: 'nucleo', label: 'Núcleo VCF' },
  { id: 'peak', label: 'Realimentación PEAK' },
  { id: 'control', label: 'CUT OFF y modulaciones' },
  { id: 'alimentacion', label: 'Alimentaciones' },
];

export function SchematicView() {
  const [layer, setLayer] = useState<LayerId>('nucleo');
  const [selectedId, setSelectedId] = useState<string>('blk-core');
  const [showModOverlay, setShowModOverlay] = useState(false);

  const selected = INSPECTOR_DATA[selectedId] ?? INSPECTOR_DATA['blk-core'];
  const relatedNodes = NODE_MAP.filter((n) => selected.nodes.includes(n.id));
  const relatedTerminals = TERMINAL_MATRIX.filter((t) => selected.nodes.includes(t.node)).slice(0, 10);

  const selectBlock = (id: string) => {
    setSelectedId(id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#242C38] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#E8ECF2]">Diagramas eléctricos y arquitectura VCF</h1>
          <p className="text-sm text-[#9AA5B4] mt-1">
            Seleccioná cualquier bloque o nodo para inspeccionar terminales, nivel de confianza y cuestiones abiertas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14181F] border border-[#242C38] rounded-md">
          {LAYERS.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                setLayer(l.id);
                if (l.id === 'general') setSelectedId('blk-source');
                if (l.id === 'nucleo') setSelectedId('blk-core');
                if (l.id === 'peak') setSelectedId('blk-peak');
                if (l.id === 'control') setSelectedId('blk-cv');
                if (l.id === 'alimentacion') setSelectedId('blk-psu');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layer === l.id ? 'bg-[#D98A2B] text-[#0D1014]' : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main split: SVG Stage + Node Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 border border-[#242C38] bg-[#0F1318] rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#242C38] bg-[#14181F]">
            <span className="font-mono text-xs text-[#9AA5B4]">
              Vista: {LAYERS.find((l) => l.id === layer)?.label} · clic en bloques para inspeccionar
            </span>
            {layer === 'peak' && (
              <label className="inline-flex items-center gap-2 text-xs text-[#9AA5B4] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showModOverlay}
                  onChange={(e) => setShowModOverlay(e.target.checked)}
                  className="accent-[#FB7185]"
                />
                Mostrar mod experimental R=470 Ω (no original)
              </label>
            )}
          </div>

          <div className="p-4 overflow-x-auto">
            {layer === 'general' && (
              <svg viewBox="0 0 820 320" className="w-full min-w-[680px] h-auto">
                <defs>
                  <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L10,5 L0,10 Z" fill="#D98A2B" />
                  </marker>
                </defs>
                {/* Exclusive input group */}
                <g onClick={() => selectBlock('blk-source')} className="cursor-pointer">
                  <rect x="24" y="64" width="150" height="168" rx="6" fill="#14181F" stroke={selectedId === 'blk-source' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="99" y="88" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">Selector exclusivo</text>
                  <rect x="44" y="102" width="110" height="28" rx="3" fill="#0D1014" stroke="#2D3746" />
                  <text x="99" y="120" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontFamily="IBM Plex Mono">VCO (Saw/Sq)</text>
                  <rect x="44" y="140" width="110" height="28" rx="3" fill="#0D1014" stroke="#2D3746" />
                  <text x="99" y="158" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontFamily="IBM Plex Mono">NOISE</text>
                  <rect x="44" y="178" width="110" height="28" rx="3" fill="#0D1014" stroke="#2D3746" />
                  <text x="99" y="196" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontFamily="IBM Plex Mono">AUDIO INPUT</text>
                  <text x="99" y="222" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">● No es mezcla</text>
                </g>

                <line x1="174" y1="148" x2="220" y2="148" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr)" />
                <text x="197" y="138" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">N004 · 8Vpp</text>

                <g onClick={() => selectBlock('blk-atten')} className="cursor-pointer">
                  <rect x="224" y="112" width="108" height="72" rx="6" fill="#14181F" stroke={selectedId === 'blk-atten' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="278" y="138" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">Divisor entrada</text>
                  <text x="278" y="156" textAnchor="middle" fill="#34D399" fontSize="11.5" fontFamily="IBM Plex Mono">1k / 1k · 10µF</text>
                  <text x="278" y="173" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">+ hacia B1</text>
                </g>

                <line x1="332" y1="148" x2="378" y2="148" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr)" />
                <text x="355" y="138" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">N005</text>

                <g onClick={() => selectBlock('blk-core')} className="cursor-pointer">
                  <rect x="382" y="88" width="154" height="120" rx="6" fill="#14181F" stroke={selectedId === 'blk-core' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="459" y="116" textAnchor="middle" fill="#E8ECF2" fontSize="12" fontWeight="600">VCF 4 polos</text>
                  <text x="459" y="136" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono">8×2SC536G + 0,22 µF</text>
                  <text x="459" y="153" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono">2×2SK44D + IC6 (1/2)</text>
                  <text x="459" y="174" textAnchor="middle" fill="#D98A2B" fontSize="10" fontFamily="IBM Plex Mono">G_diff = 56 (0,224 V/V)</text>
                  <text x="459" y="194" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">● SM pág. 4–5</text>
                </g>

                <line x1="536" y1="148" x2="588" y2="148" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr)" />
                <text x="562" y="138" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">N019</text>

                <g onClick={() => selectBlock('blk-vca-hpf')} className="cursor-pointer">
                  <rect x="592" y="112" width="102" height="72" rx="6" fill="#14181F" stroke={selectedId === 'blk-vca-hpf' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="643" y="140" textAnchor="middle" fill="#E8ECF2" fontSize="12" fontWeight="600">VCA</text>
                  <text x="643" y="159" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono">ENV II + Gain</text>
                </g>

                <line x1="694" y1="148" x2="720" y2="148" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr)" />

                <g onClick={() => selectBlock('blk-vca-hpf')} className="cursor-pointer">
                  <rect x="724" y="112" width="76" height="72" rx="6" fill="#14181F" stroke={selectedId === 'blk-vca-hpf' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="762" y="140" textAnchor="middle" fill="#E8ECF2" fontSize="12" fontWeight="600">HPF</text>
                  <text x="762" y="159" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono">→ Vol</text>
                </g>

                {/* Modulation input */}
                <g onClick={() => selectBlock('blk-cv')} className="cursor-pointer">
                  <rect x="382" y="246" width="154" height="50" rx="6" fill="#14181F" stroke={selectedId === 'blk-cv' ? '#D98A2B' : '#FBBF24'} strokeWidth="1.5" />
                  <text x="459" y="268" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">ENV I · LFO · VCO · EXP</text>
                  <text x="459" y="284" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">Control de corte</text>
                </g>
                <line x1="459" y1="246" x2="459" y2="212" stroke="#FBBF24" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#arr)" />

                {/* Kenton exclusion note */}
                <rect x="24" y="256" width="308" height="40" rx="4" fill="#171216" stroke="#FB7185" strokeDasharray="4 3" strokeWidth="1" />
                <text x="178" y="274" textAnchor="middle" fill="#FB7185" fontSize="10" fontFamily="IBM Plex Mono">EXCLUIDO: Retrofit Kenton (1 V/oct · Gate · Filter CV)</text>
                <text x="178" y="288" textAnchor="middle" fill="#9AA5B4" fontSize="9">No pertenece al circuito de fábrica Hawai 100F</text>
              </svg>
            )}

            {layer === 'nucleo' && (
              <svg viewBox="0 0 840 430" className="w-full min-w-[700px] h-auto">
                <defs>
                  <marker id="arr2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L10,5 L0,10 Z" fill="#D98A2B" />
                  </marker>
                </defs>

                {/* Central 4-stage core */}
                <g onClick={() => selectBlock('blk-core')} className="cursor-pointer">
                  <rect x="250" y="34" width="240" height="232" rx="6" fill="#14181F" stroke={selectedId === 'blk-core' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="370" y="56" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">Núcleo VCF (8×2SC536G NPN)</text>
                  <text x="370" y="72" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">+10 V → 220 Ω → 4×150 Ω → 1 kΩ</text>

                  {[0, 1, 2, 3].map((stage) => {
                    const y = 86 + stage * 42;
                    const polarity = stage % 2 === 0 ? '+ izq' : '+ der';
                    return (
                      <g key={stage}>
                        <rect x="272" y={y} width="196" height="32" rx="3" fill="#0D1014" stroke="#2D3746" />
                        <text x="315" y={y + 20} textAnchor="middle" fill="#E8ECF2" fontSize="10" fontFamily="IBM Plex Mono">Par {4 - stage}</text>
                        <line x1="348" y1={y + 16} x2="380" y2={y + 16} stroke="#9AA5B4" strokeWidth="1.5" />
                        <line x1="380" y1={y + 8} x2="380" y2={y + 24} stroke="#D98A2B" strokeWidth="2" />
                        <line x1="387" y1={y + 8} x2="387" y2={y + 24} stroke="#D98A2B" strokeWidth="2" />
                        <text x="428" y={y + 20} textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">0,22 µF ({polarity})</text>
                      </g>
                    );
                  })}
                  <text x="370" y="256" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">● SM pág. 5: N_BIAS = +5,49 V DC (1820 Ω total)</text>
                </g>

                {/* Input left */}
                <g onClick={() => selectBlock('blk-atten')} className="cursor-pointer">
                  <rect x="22" y="182" width="160" height="58" rx="5" fill="#14181F" stroke={selectedId === 'blk-atten' ? '#D98A2B' : '#34D399'} strokeWidth="1.5" />
                  <text x="102" y="206" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">Entrada (1k / 1k)</text>
                  <text x="102" y="224" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">10 µF (+ abajo) → B1</text>
                </g>
                <line x1="182" y1="211" x2="250" y2="211" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr2)" />

                {/* FET Buffer 1 */}
                <g onClick={() => selectBlock('blk-fet1')} className="cursor-pointer">
                  <rect x="528" y="42" width="128" height="72" rx="5" fill="#14181F" stroke={selectedId === 'blk-fet1' ? '#D98A2B' : '#34D399'} strokeWidth="1.5" />
                  <text x="592" y="64" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">W-J1 (2SK44D)</text>
                  <text x="592" y="81" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">D=+15 V · 56 kΩ</text>
                  <text x="592" y="99" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">● N012 → N013</text>
                </g>
                <line x1="490" y1="98" x2="528" y2="78" stroke="#9AA5B4" strokeWidth="1.5" />

                {/* FET Buffer 2 */}
                <g onClick={() => selectBlock('blk-fet2')} className="cursor-pointer">
                  <rect x="528" y="138" width="128" height="72" rx="5" fill="#14181F" stroke={selectedId === 'blk-fet2' ? '#D98A2B' : '#34D399'} strokeWidth="1.5" />
                  <text x="592" y="160" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">W-J2 (2SK44D)</text>
                  <text x="592" y="177" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">D=+15 V · 56 kΩ</text>
                  <text x="592" y="195" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">● N011 → N014</text>
                </g>
                <line x1="490" y1="150" x2="528" y2="174" stroke="#9AA5B4" strokeWidth="1.5" />

                {/* IC6 (1/2) op-amp */}
                <g onClick={() => selectBlock('blk-ic6')} className="cursor-pointer">
                  <polygon points="700,72 800,126 700,180" fill="#14181F" stroke={selectedId === 'blk-ic6' ? '#D98A2B' : '#34D399'} strokeWidth="1.8" />
                  <text x="735" y="122" textAnchor="middle" fill="#E8ECF2" fontSize="10.5" fontFamily="IBM Plex Mono" fontWeight="600">IC6</text>
                  <text x="735" y="137" textAnchor="middle" fill="#9AA5B4" fontSize="9" fontFamily="IBM Plex Mono">1458C</text>
                  <text x="708" y="106" fill="#E8ECF2" fontSize="12" fontFamily="IBM Plex Mono">−</text>
                  <text x="708" y="156" fill="#E8ECF2" fontSize="12" fontFamily="IBM Plex Mono">+</text>
                  <text x="752" y="64" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">pin 8: +15 V</text>
                  <text x="752" y="196" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">pin 4: −15 V</text>
                  <text x="794" y="114" textAnchor="end" fill="#E8ECF2" fontSize="9" fontFamily="IBM Plex Mono">N019</text>
                </g>
                <line x1="656" y1="78" x2="700" y2="100" stroke="#9AA5B4" strokeWidth="1.5" />
                <text x="678" y="75" textAnchor="middle" fill="#9AA5B4" fontSize="8.5" fontFamily="IBM Plex Mono">10k</text>
                <line x1="656" y1="174" x2="700" y2="152" stroke="#9AA5B4" strokeWidth="1.5" />
                <text x="678" y="180" textAnchor="middle" fill="#9AA5B4" fontSize="8.5" fontFamily="IBM Plex Mono">10k</text>

                {/* Feedback label back to 2SC1583 B2 */}
                <path d="M800,126 L818,126 L818,350 L500,350" fill="none" stroke="#34D399" strokeWidth="1.5" strokeDasharray="5 3" markerEnd="url(#arr2)" />
                <text x="660" y="340" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">PEAK 100kA (serie) → 10 µF (+ izq.) → B2</text>

                {/* Bottom differential pair 2SC1583 + Exp converter */}
                <g onClick={() => selectBlock('blk-diff')} className="cursor-pointer">
                  <rect x="240" y="302" width="260" height="96" rx="6" fill="#14181F" stroke={selectedId === 'blk-diff' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="370" y="325" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">2SC1583 (par entrada) + 2×2SC536G (exp.)</text>
                  <text x="370" y="344" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">1:C1 · 2:B1(in) · 3:E(470Ω) · 4:B2(PEAK) · 5:C2</text>
                  <text x="370" y="364" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">100 µF (+ arr.) · 150k · 390k · 1,8k (+3300 PPM)</text>
                  <text x="370" y="384" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">● Todos los pines verificados en SM pág. 5</text>
                </g>
                <line x1="370" y1="302" x2="370" y2="266" stroke="#D98A2B" strokeWidth="1.8" markerEnd="url(#arr2)" />
                <text x="394" y="288" fill="#9AA5B4" fontSize="9" fontFamily="IBM Plex Mono">C1 / C2</text>

                {/* CV input to Q_cv1 */}
                <g onClick={() => selectBlock('blk-cv')} className="cursor-pointer">
                  <rect x="22" y="318" width="160" height="62" rx="5" fill="#14181F" stroke={selectedId === 'blk-cv' ? '#D98A2B' : '#34D399'} strokeWidth="1.5" />
                  <text x="102" y="344" textAnchor="middle" fill="#E8ECF2" fontSize="11" fontWeight="600">CUT OFF / Modulaciones</text>
                  <text x="102" y="362" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">● Suma en N020 (Q_cv1)</text>
                </g>
                <line x1="182" y1="349" x2="240" y2="349" stroke="#34D399" strokeWidth="1.5" markerEnd="url(#arr2)" />
              </svg>
            )}

            {layer === 'peak' && (
              <svg viewBox="0 0 820 320" className="w-full min-w-[680px] h-auto">
                <defs>
                  <marker id="arr3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L10,5 L0,10 Z" fill="#D98A2B" />
                  </marker>
                </defs>
                <g onClick={() => selectBlock('blk-ic6')} className="cursor-pointer">
                  <rect x="30" y="64" width="150" height="84" rx="5" fill="#14181F" stroke={selectedId === 'blk-ic6' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="105" y="96" textAnchor="middle" fill="#E8ECF2" fontSize="12" fontWeight="600">IC6 (1/2) OUT A</text>
                  <text x="105" y="114" textAnchor="middle" fill="#9AA5B4" fontSize="10" fontFamily="IBM Plex Mono">Pin 1 · N019</text>
                  <text x="105" y="132" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">Rf = 560 kΩ</text>
                </g>

                <line x1="180" y1="106" x2="248" y2="106" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr3)" />

                <g onClick={() => selectBlock('blk-peak')} className="cursor-pointer">
                  <rect x="252" y="54" width="158" height="122" rx="5" fill="#14181F" stroke={selectedId === 'blk-peak' ? '#D98A2B' : '#34D399'} strokeWidth="1.75" />
                  <text x="331" y="79" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">Potenciómetro PEAK</text>
                  <text x="331" y="98" textAnchor="middle" fill="#D98A2B" fontSize="12" fontFamily="IBM Plex Mono">100 kΩ (A)</text>
                  <text x="331" y="118" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">Reóstato serie (2 term.)</text>
                  <text x="331" y="136" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">● Sin conexión a GND</text>
                  <text x="331" y="158" textAnchor="middle" fill="#9AA5B4" fontSize="9">Explica resonancia residual</text>
                </g>

                <line x1="410" y1="106" x2="466" y2="106" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr3)" />
                <text x="438" y="95" textAnchor="middle" fill="#9AA5B4" fontSize="9" fontFamily="IBM Plex Mono">N021</text>

                {/* 10uF Cap */}
                <g onClick={() => selectBlock('blk-peak')} className="cursor-pointer">
                  <rect x="470" y="68" width="110" height="76" rx="5" fill="#14181F" stroke="#34D399" strokeWidth="1.75" />
                  <text x="525" y="96" textAnchor="middle" fill="#E8ECF2" fontSize="12" fontFamily="IBM Plex Mono" fontWeight="600">10 µF</text>
                  <text x="525" y="114" textAnchor="middle" fill="#34D399" fontSize="9" fontFamily="IBM Plex Mono">− der. / + izq.</text>
                  <text x="525" y="130" textAnchor="middle" fill="#9AA5B4" fontSize="9">Acoplo AC (+5,49 V)</text>
                </g>

                <line x1="580" y1="106" x2="640" y2="106" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr3)" />

                <g onClick={() => selectBlock('blk-diff')} className="cursor-pointer">
                  <rect x="644" y="64" width="146" height="84" rx="5" fill="#14181F" stroke="#34D399" strokeWidth="1.75" />
                  <text x="717" y="94" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">2SC1583 pin 4 (B2)</text>
                  <text x="717" y="114" textAnchor="middle" fill="#34D399" fontSize="10" fontFamily="IBM Plex Mono">470 Ω → N_BIAS</text>
                  <text x="717" y="132" textAnchor="middle" fill="#9AA5B4" fontSize="9.5">N006 (+5,49 V DC)</text>
                </g>

                {/* Note confirming no GND leg */}
                <text x="331" y="210" textAnchor="middle" fill="#34D399" fontSize="9.5" fontFamily="IBM Plex Mono">● SM pág. 5: cursor unido a entrada (no a GND)</text>
                <text x="331" y="226" textAnchor="middle" fill="#9AA5B4" fontSize="9">En mínimo: 100 kΩ sobre 470 Ω (acople finito)</text>

                {showModOverlay && (
                  <g>
                    <rect x="442" y="204" width="234" height="58" rx="4" fill="#1B1316" stroke="#FB7185" strokeWidth="1.5" strokeDasharray="5 3" />
                    <text x="559" y="226" textAnchor="middle" fill="#FB7185" fontSize="10.5" fontFamily="IBM Plex Mono" fontWeight="600">
                      MOD EXPERIMENTAL: R = 470 Ω
                    </text>
                    <text x="559" y="244" textAnchor="middle" fill="#9AA5B4" fontSize="9.5">
                      Excluida del modelo original. Atenúa realimentación residual.
                    </text>
                  </g>
                )}

                <text x="410" y="294" textAnchor="middle" fill="#6D7888" fontSize="10" fontFamily="IBM Plex Mono">
                  Condición de autooscilación (Barkhausen): fase de lazo = 180° (inversión + 4 polos) y ganancia de lazo |β·A| ≥ 1
                </text>
              </svg>
            )}

            {layer === 'control' && (
              <svg viewBox="0 0 820 340" className="w-full min-w-[680px] h-auto">
                <defs>
                  <marker id="arr4" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L10,5 L0,10 Z" fill="#FBBF24" />
                  </marker>
                </defs>
                {[
                  { label: 'FILTER ADJ.', sub: '50 kΩ trimmer · K.CV → 47 kΩ 1%', y: 24 },
                  { label: 'CUT OFF', sub: '50 kΩ (B) · +10 V–GND → 82 kΩ 1%', y: 82 },
                  { label: 'LFO', sub: '50 kΩ (A) · 0,03–50 Hz → 82 kΩ', y: 140 },
                  { label: 'ENV I', sub: '50 kΩ (A) · envolvente → 100 kΩ', y: 198 },
                  { label: 'EXP. / VCO→VCF', sub: '50 kΩ (A) · Saw/Sq/EXP. → 82 kΩ', y: 256 },
                ].map((ctrl) => (
                  <g key={ctrl.label} onClick={() => selectBlock('blk-cv')} className="cursor-pointer">
                    <rect x="28" y={ctrl.y} width="224" height="44" rx="4" fill="#14181F" stroke="#34D399" strokeWidth="1.25" />
                    <text x="42" y={ctrl.y + 19} fill="#E8ECF2" fontSize="11" fontWeight="600" fontFamily="IBM Plex Mono">{ctrl.label}</text>
                    <text x="42" y={ctrl.y + 34} fill="#9AA5B4" fontSize="9.5">{ctrl.sub}</text>
                    <line
                      x1="252"
                      y1={ctrl.y + 22}
                      x2="382"
                      y2={170}
                      stroke="#34D399"
                      strokeWidth="1.4"
                    />
                  </g>
                ))}

                <rect x="382" y="102" width="184" height="136" rx="5" fill="#14181F" stroke="#34D399" strokeWidth="1.6" />
                <text x="474" y="130" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">Nodo N020 (suma CV)</text>
                <text x="474" y="152" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">390 kΩ → −15 V</text>
                <text x="474" y="170" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">1,8 kΩ (+3300 PPM) → GND</text>
                <text x="474" y="194" textAnchor="middle" fill="#34D399" fontSize="9">● Los 5 canales convergen</text>
                <text x="474" y="212" textAnchor="middle" fill="#6D7888" fontSize="8.5">(560 kΩ / ENV es de VCO)</text>

                <line x1="566" y1="170" x2="626" y2="170" stroke="#D98A2B" strokeWidth="2" markerEnd="url(#arr4)" />

                <g onClick={() => selectBlock('blk-diff')} className="cursor-pointer">
                  <rect x="630" y="124" width="164" height="92" rx="5" fill="#14181F" stroke="#34D399" strokeWidth="1.75" />
                  <text x="712" y="154" textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontWeight="600">2×2SC536G (exp.)</text>
                  <text x="712" y="173" textAnchor="middle" fill="#9AA5B4" fontSize="9.5" fontFamily="IBM Plex Mono">150 kΩ a +10 V → Q_cv2</text>
                  <text x="712" y="192" textAnchor="middle" fill="#9AA5B4" fontSize="9" fontFamily="IBM Plex Mono">470 Ω → 2SC1583 pin 3</text>
                </g>
              </svg>
            )}

            {layer === 'alimentacion' && (
              <svg viewBox="0 0 820 300" className="w-full min-w-[680px] h-auto">
                {[
                  { rail: '+15 V (N001)', y: 50, color: '#34D399', targets: '● IC6 pin 8 · Drains 2SK44D (W-J1 / W-J2)' },
                  { rail: '+10 V (N003)', y: 120, color: '#34D399', targets: '● Tope ladder · 220Ω+4×150Ω+1kΩ · 150k Q_cv1 · CUT OFF 50k(B)' },
                  { rail: 'GND (N000)', y: 190, color: '#34D399', targets: '● 1k entrada · 56k×2 FET · 560k IC6 · 1k//100µF− · Q_cv1/2 · 1,8k' },
                  { rail: '−15 V (N002)', y: 260, color: '#34D399', targets: '● IC6 pin 4 · 390 kΩ polarización N020' },
                ].map((r) => (
                  <g key={r.rail} onClick={() => selectBlock('blk-psu')} className="cursor-pointer">
                    <line x1="168" y1={r.y} x2="790" y2={r.y} stroke={r.color} strokeWidth="2.5" />
                    <rect x="24" y={r.y - 20} width="144" height="40" rx="4" fill="#14181F" stroke={r.color} strokeWidth="1.5" />
                    <text x="96" y={r.y + 4} textAnchor="middle" fill="#E8ECF2" fontSize="11.5" fontFamily="IBM Plex Mono" fontWeight="600">
                      {r.rail}
                    </text>
                    <text x="190" y={r.y - 10} fill="#E8ECF2" fontSize="10.5">{r.targets}</text>
                  </g>
                ))}
              </svg>
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="xl:col-span-4 border border-[#242C38] bg-[#14181F] rounded-lg p-5 space-y-5">
          <div className="space-y-2 border-b border-[#242C38] pb-4">
            <ConfidenceText level={selected.confidence} />
            <h2 className="text-lg font-semibold text-[#E8ECF2]">{selected.title}</h2>
            <p className="font-mono text-xs text-[#D98A2B]">{selected.subtitle}</p>
          </div>

          <p className="text-sm text-[#9AA5B4] leading-relaxed">{selected.description}</p>

          {selected.pending && (
            <div className="border border-[#FB7185]/40 bg-[#1B1316] rounded-md p-3.5 space-y-1">
              <p className="text-xs font-mono font-medium text-[#FB7185]">Verificación pendiente</p>
              <p className="text-xs text-[#E8ECF2]/90 leading-relaxed">{selected.pending}</p>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-mono text-[#9AA5B4]">Nodos asociados ({relatedNodes.length})</h3>
            <div className="divide-y divide-[#242C38] border border-[#242C38] rounded bg-[#0F1318]">
              {relatedNodes.map((n) => (
                <div key={n.id} className="px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#E8ECF2]">{n.id} · {n.label}</span>
                    <span className="text-[11px] font-mono text-[#6D7888]">{n.kind}</span>
                  </div>
                  <p className="text-[11px] text-[#9AA5B4]">{n.voltageEstimate}</p>
                </div>
              ))}
            </div>
          </div>

          {relatedTerminals.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-mono text-[#9AA5B4]">Terminales vinculados</h3>
              <div className="space-y-1.5 text-xs">
                {relatedTerminals.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 border-b border-[#242C38] pb-1.5">
                    <span className="text-[#E8ECF2] truncate">{t.component} · {t.terminal}</span>
                    <span className="font-mono text-[#D98A2B] shrink-0">{t.node}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
