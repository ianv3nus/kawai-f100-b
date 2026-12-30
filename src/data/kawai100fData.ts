export type ConfidenceLevel = 'CONFIRMADO' | 'INFERIDO' | 'ILEGIBLE';

export type NodeKind =
  | 'unión'
  | 'cruce sin unión'
  | 'masa'
  | 'alimentación'
  | 'externa'
  | 'interno op-amp'
  | 'control';

export type EvidenceCategory = 'A' | 'B' | 'C' | 'D' | 'E';

export type SubsystemId =
  | 'entrada'
  | 'nucleo'
  | 'diferencial'
  | 'opamp'
  | 'peak'
  | 'control'
  | 'alimentacion';

export interface EvidenceSource {
  id: string;
  title: string;
  category: 'Primaria' | 'Complementaria' | 'Datasheet' | 'Independiente' | 'Secundaria' | 'Modificación (excluida)';
  hierarchyRank: number;
  url: string;
  pagesOrRegion: string;
  scope: string;
  reliabilityNote: string;
}

export interface EvidenceClassificationRow {
  group: EvidenceCategory;
  groupLabel: string;
  item: string;
  valueOrFact: string;
  source: string;
  note: string;
}

export interface SemiconductorSpec {
  id: string;
  model: string;
  type: string;
  packageName: string;
  manufacturerRef: string;
  pinOrderLabel: string;
  pins: { number: number; name: string; role: string }[];
  ratings: { label: string; value: string }[];
  vcfUsage: string;
  status: ConfidenceLevel;
  cautionNote: string;
  equivalentNote?: string;
}

export interface ComponentRecord {
  workingId: string;
  factoryRef: string;
  category: 'Transistor bipolar' | 'JFET' | 'Operacional' | 'Resistencia' | 'Condensador' | 'Potenciómetro' | 'Entrada';
  subsystem: SubsystemId;
  valueOrModel: string;
  toleranceOrTaper?: string;
  polarityNote?: string;
  sourceRef: string;
  confidence: ConfidenceLevel;
  notes: string;
}

export interface TerminalConnection {
  id: string;
  component: string;
  factoryRef: string;
  terminal: string;
  node: string;
  subsystem: SubsystemId;
  evidence: string;
  confidence: ConfidenceLevel;
  rationale?: string;
}

export interface NodeRecord {
  id: string;
  label: string;
  kind: NodeKind;
  subsystem: SubsystemId;
  terminals: string[];
  voltageEstimate: string;
  crossingNote?: string;
  description: string;
  confidence: ConfidenceLevel;
}

export interface DiscrepancyItem {
  id: string;
  topic: string;
  severity: 'Alta' | 'Media' | 'Control';
  status: 'Abierta' | 'Documentada' | 'Excluida del original';
  sourcesCompared: string;
  finding: string;
  requiredVerification: string;
}

export interface RailBudgetItem {
  rail: string;
  nominalVoltage: string;
  confirmedConsumers: string;
  inferredConsumers: string;
  missingData: string;
  confidence: ConfidenceLevel;
}

export const SUBSYSTEM_LABELS: Record<SubsystemId, string> = {
  entrada: 'Entrada y atenuación',
  nucleo: 'Núcleo de 4 etapas + FET',
  diferencial: 'Par 2SC1583 y polarización',
  opamp: 'Etapa operacional IC6 (1/2)',
  peak: 'Realimentación PEAK',
  control: 'CUT OFF y modulaciones',
  alimentacion: 'Alimentación y masa',
};

export const EVIDENCE_SOURCES: EvidenceSource[] = [
  {
    id: 'SRC-SM',
    title: 'Kawai 100F Service Manual',
    category: 'Primaria',
    hierarchyRank: 1,
    url: 'https://www.synthxl.com/wp-content/uploads/2018/02/Kawai-100F-Service-Manual.pdf',
    pagesOrRegion: 'Pág. 4 (leyenda) y Pág. 5 (esquema completo)',
    scope: 'Esquema eléctrico, valores nominales, designadores de fábrica (IC6), rieles ±15 V / +10 V.',
    reliabilityNote: 'Fuente primaria para validar conexiones. Zonas de baja resolución requieren contraste antes de cerrar nodos.',
  },
  {
    id: 'SRC-OM',
    title: 'Kawai 100F Owner’s Manual',
    category: 'Primaria',
    hierarchyRank: 2,
    url: 'https://www.synthxl.com/wp-content/uploads/2018/02/Kawai-100F-Owner-Manual.pdf',
    pagesOrRegion: 'Diagrama de bloques y controles VCF/VCA/HPF',
    scope: 'Ruta exclusiva VCO / NOISE / AUDIO INPUT → VCF → VCA → HPF → Volumen → Salidas. Autooscilación con PEAK alto.',
    reliabilityNote: 'Determina el comportamiento funcional oficial; no reemplaza conexiones eléctricas.',
  },
  {
    id: 'SRC-TS',
    title: 'Esquema Teisco S-100F',
    category: 'Complementaria',
    hierarchyRank: 3,
    url: 'https://www.emusic-diy.org/_media/manuals%3Ateiscomanuals%3As100f.gif',
    pagesOrRegion: 'Región VCF / VCA',
    scope: 'Contraste de valores y nomenclatura entre variantes Kawai 100F y Teisco S-100F.',
    reliabilityNote: 'No asumir identidad total sin cotejar cada nodo y revisión de placa.',
  },
  {
    id: 'SRC-SR',
    title: 'Galería de reparación Kawai S-100F (Studio Repair)',
    category: 'Complementaria',
    hierarchyRank: 3,
    url: 'https://studiorepair.com/gallery/Kawai/S-100F/index.html',
    pagesOrRegion: 'Placas internas y encapsulados',
    scope: 'Verificación física de encapsulados (SIP-5, TO-92, DIP-8), disposición de potenciómetros y condensadores.',
    reliabilityNote: 'Confirma plausibilidad física; no sustituye la traza del esquema.',
  },
  {
    id: 'SRC-DS',
    title: 'Datasheets de semiconductores (2SC1583, 2SC536G, 2SA564R, 2SK44D, µPC1458C)',
    category: 'Datasheet',
    hierarchyRank: 4,
    url: 'https://www.alldatasheet.com/',
    pagesOrRegion: 'Pinout, hFE, IDSS, VCEO, alimentación',
    scope: 'Confirmación física de terminales (E-C-B, D-S-G, C1-B1-E-B2-C2, PDIP-8).',
    reliabilityNote: 'Evita errores graves de deducción gráfica por forma de símbolo.',
  },
  {
    id: 'SRC-IND',
    title: 'Análisis electrónico independiente VCF/VCA (asahi-net.or.jp)',
    category: 'Independiente',
    hierarchyRank: 5,
    url: 'http://www.asahi-net.or.jp/',
    pagesOrRegion: 'Cálculos de ganancia y realimentación PEAK',
    scope: 'Atenuación 1/125 (8 Vpp → 64 mVpp), núcleo 1/4, ganancia op-amp 112, Gtotal = 0,224. Nota de mod experimental 470 Ω.',
    reliabilityNote: 'Evidencia secundaria: los cálculos deben verificarse desde la netlist y la mod de 470 Ω se excluye del modelo original.',
  },
  {
    id: 'SRC-SEC',
    title: 'Polynominal / GreatSynthesizers / MatrixSynth',
    category: 'Secundaria',
    hierarchyRank: 6,
    url: 'https://greatsynthesizers.com/',
    pagesOrRegion: 'Arquitectura de panel y especificaciones',
    scope: 'Contexto funcional: rango documental 16 Hz–32 kHz, LFO hasta 50 Hz, 2 envolventes, VCO 64′–2′ + LOW.',
    reliabilityNote: 'El rango 16 Hz–32 kHz es especificación promocional/documental, no curva medida.',
  },
  {
    id: 'SRC-KEN',
    title: 'Documentación Kenton (kit CV/Gate retrofit)',
    category: 'Modificación (excluida)',
    hierarchyRank: 7,
    url: 'https://kentonuk.com/',
    pagesOrRegion: 'Notas de interfaz 1 V/oct, Gate, Filter CV',
    scope: 'Aislamiento explícito de modificaciones posteriores.',
    reliabilityNote: 'EXCLUIDO DEL CIRCUITO ORIGINAL. No forma parte del esquema de fábrica.',
  },
];

export const EVIDENCE_CLASSIFICATION: EvidenceClassificationRow[] = [
  {
    group: 'A',
    groupLabel: 'Confirmado por esquema original',
    item: 'Amplificador operacional de salida VCF',
    valueOrFact: 'µPC1458C, IC6 (1/2)',
    source: 'Service Manual págs. 4–5',
    note: 'Único designador de fábrica verificado directamente en el dossier base.',
  },
  {
    group: 'A',
    groupLabel: 'Confirmado por esquema original',
    item: 'Par diferencial dual',
    valueOrFact: '2SC1583 (emisor común interno)',
    source: 'Service Manual págs. 4–5',
    note: 'Presente explícitamente en el esquema del VCF; asignación exacta de sus 5 pines aún en verificación de trazado.',
  },
  {
    group: 'A',
    groupLabel: 'Confirmado por esquema original',
    item: 'Rieles de alimentación presentes',
    valueOrFact: '+15 V, −15 V, +10 V y masa (GND)',
    source: 'Service Manual pág. 5',
    note: 'La distribución terminal por terminal por bloque debe cerrarse sin asumir rieles iguales.',
  },
  {
    group: 'A',
    groupLabel: 'Confirmado por esquema original',
    item: 'Valores pasivos en núcleo y redes',
    valueOrFact: '0,22 µF; 150 Ω; 220 Ω; 56 kΩ; 470 Ω; 100 µF; 1 kΩ; 150 kΩ; 390 kΩ; 1,8 kΩ; 10 kΩ; 560 kΩ; 10 µF; 82 kΩ; 47 kΩ; 100 kΩ',
    source: 'Service Manual + Dossier §4',
    note: 'Valores listados en inventario; resta confirmar la conexión individual de cada terminal en zonas densas.',
  },
  {
    group: 'A',
    groupLabel: 'Confirmado por esquema original',
    item: 'Controles de panel del bloque VCF',
    valueOrFact: 'PEAK 100 kΩ(A); CUT OFF 50 kΩ(B); FILTER ADJ. 50 kΩ(A); LFO 50 kΩ(A); ENV 50 kΩ(A); ENV I 50 kΩ(A); EXP.',
    source: 'Service Manual + Dossier §4.3–4.4',
    note: 'Respetar las curvas logarítmica (A) y lineal (B) documentadas.',
  },
  {
    group: 'B',
    groupLabel: 'Confirmado por documentación original',
    item: 'Ruta de señal principal',
    valueOrFact: 'VCO / NOISE / AUDIO INPUT → VCF → VCA → HPF → Volumen → Salidas',
    source: 'Owner’s Manual',
    note: 'La selección de fuente es estrictamente exclusiva (no es mezclador de las tres señales).',
  },
  {
    group: 'B',
    groupLabel: 'Confirmado por documentación original',
    item: 'Respuesta funcional del VCF',
    valueOrFact: 'Pasa-bajos 4 polos (~24 dB/oct), autooscilación con PEAK elevado',
    source: 'Owner’s Manual + análisis funcional',
    note: 'Rango 16 Hz–32 kHz clasificado como especificación documental, no medición.',
  },
  {
    group: 'C',
    groupLabel: 'Respaldado por datasheets',
    item: 'Pinout 2SC1583 (Mitsubishi SIP-5)',
    valueOrFact: '1: C1 · 2: B1 · 3: E (común) · 4: B2 · 5: C2 (50 V, 100 mA)',
    source: 'Datasheet 2SC1583',
    note: 'Ambos transistores NPN comparten el terminal 3 (emisor).',
  },
  {
    group: 'C',
    groupLabel: 'Respaldado por datasheets',
    item: 'Pinout 2SC536G y 2SA564R (TO-92)',
    valueOrFact: 'E–C–B (frente plano hacia el observador, patas hacia abajo)',
    source: 'Datasheets Sanyo / Panasonic',
    note: '2SC536G NPN (50 V, 150 mA); 2SA564R PNP (25 V, 100 mA).',
  },
  {
    group: 'C',
    groupLabel: 'Respaldado por datasheets',
    item: 'Pinout 2SK44D (TO-92 N-JFET)',
    valueOrFact: '1: Drain · 2: Source · 3: Gate (equiv. 2SK30A-Y, IDSS 2,6–6,5 mA)',
    source: 'Datasheet Toshiba / tablas de equivalencia',
    note: 'Precaución crítica: orden D-S-G, distinto al D-G-S de JFET europeos/americanos.',
  },
  {
    group: 'C',
    groupLabel: 'Respaldado por datasheets',
    item: 'Pinout µPC1458C (PDIP-8)',
    valueOrFact: '1: Out A · 2: −In A · 3: +In A · 4: V− (−15 V) · 5: +In B · 6: −In B · 7: Out B · 8: V+ (+15 V)',
    source: 'Datasheet NEC µPC1458C',
    note: 'Equivalente dual 741; con fuente partida el pin 4 va a −15 V (no a masa).',
  },
  {
    group: 'D',
    groupLabel: 'Proveniente de análisis independiente',
    item: 'Cadena de ganancia en corte abierto',
    valueOrFact: '8 Vpp × (1/125) = 64 mVpp → ×(1/4) → ×112 ⇒ Gtotal = 0,224',
    source: 'asahi-net.or.jp',
    note: 'Debe contrastarse y recalcularse desde la netlist cerrada; no se fuerza ningún valor.',
  },
  {
    group: 'D',
    groupLabel: 'Proveniente de análisis independiente',
    item: 'Realimentación residual PEAK y mod experimental',
    valueOrFact: 'Resonancia residual con PEAK en mínimo; mod experimental con 470 Ω',
    source: 'asahi-net.or.jp',
    note: 'La resistencia de 470 Ω NO pertenece al circuito de fábrica; se aísla solo para comparación.',
  },
  {
    group: 'E',
    groupLabel: 'Hipótesis todavía pendientes',
    item: 'Cierre físico de nodos de baja resolución',
    valueOrFact: 'Polaridad de 10 µF, nodo exacto de inyección PEAK, simetría real de los 4 pares y asignación individual de 2SK44D',
    source: 'Dossier §9 (12 cuestiones)',
    note: 'Requiere inspección a alta resolución de Kawai SM pág. 5 y Teisco S-100F.gif + contraste en PCB.',
  },
];

export const SEMICONDUCTOR_SPECS: SemiconductorSpec[] = [
  {
    id: '2SC1583',
    model: '2SC1583',
    type: 'Par dual NPN apareado',
    packageName: 'SIP-5',
    manufacturerRef: 'Mitsubishi / JCET',
    pinOrderLabel: 'Vista frontal (marca visible, pines abajo): C1 – B1 – E – B2 – C2',
    pins: [
      { number: 1, name: 'C1', role: 'Colector transistor 1' },
      { number: 2, name: 'B1', role: 'Base transistor 1' },
      { number: 3, name: 'E', role: 'Emisor compartido interno' },
      { number: 4, name: 'B2', role: 'Base transistor 2' },
      { number: 5, name: 'C2', role: 'Colector transistor 2' },
    ],
    ratings: [
      { label: 'VCEO', value: '50 V' },
      { label: 'IC máx.', value: '100 mA' },
      { label: 'PC', value: '400 mW' },
      { label: 'hFE (grados F/G)', value: '250–1200' },
      { label: 'fT típ.', value: '150 MHz' },
    ],
    vcfUsage: 'Sección diferencial adicional del VCF (confirmado por esquema).',
    status: 'CONFIRMADO',
    cautionNote: 'El emisor común (pin 3) impone un acoplamiento térmico y eléctrico indivisible entre Q1 y Q2.',
    equivalentNote: 'Complementario dual del PNP 2SA798.',
  },
  {
    id: '2SC536G',
    model: '2SC536G',
    type: 'Transistor NPN señal pequeña',
    packageName: 'TO-92',
    manufacturerRef: 'Sanyo',
    pinOrderLabel: 'Vista frontal plana, pines abajo: E – C – B',
    pins: [
      { number: 1, name: 'E', role: 'Emisor' },
      { number: 2, name: 'C', role: 'Colector' },
      { number: 3, name: 'B', role: 'Base' },
    ],
    ratings: [
      { label: 'VCEO', value: '50 V' },
      { label: 'IC máx.', value: '150 mA' },
      { label: 'PC', value: '500 mW' },
      { label: 'Grado G', value: 'Rango hFE medio-alto' },
    ],
    vcfUsage: 'Candidato principal para pares bipolares NPN / polarización del núcleo.',
    status: 'INFERIDO',
    cautionNote: 'Verificar asignación individual posición por posición en la leyenda de pág. 4 del Service Manual.',
  },
  {
    id: '2SA564R',
    model: '2SA564R',
    type: 'Transistor PNP señal pequeña',
    packageName: 'TO-92',
    manufacturerRef: 'Matsushita / Panasonic',
    pinOrderLabel: 'Vista frontal plana, pines abajo: E – C – B',
    pins: [
      { number: 1, name: 'E', role: 'Emisor' },
      { number: 2, name: 'C', role: 'Colector' },
      { number: 3, name: 'B', role: 'Base' },
    ],
    ratings: [
      { label: 'VCEO', value: '25 V' },
      { label: 'IC máx.', value: '100 mA' },
      { label: 'Grado R', value: 'Agrupamiento hFE acotado' },
    ],
    vcfUsage: 'Posible fuente de corriente / polarización inferior o etapas complementarias.',
    status: 'INFERIDO',
    cautionNote: 'Confirmar polaridad PNP exacta y VCE disponible frente a los rieles ±15 V (total 30 V > VCEO 25 V).',
    equivalentNote: 'Frecuentemente complementado con 2SC828 / 2SC536 en audio japonés.',
  },
  {
    id: '2SK44D',
    model: '2SK44D',
    type: 'JFET canal N (deplexión)',
    packageName: 'TO-92 / TO-92S',
    manufacturerRef: 'Toshiba',
    pinOrderLabel: 'Vista frontal plana, pines abajo: D – S – G',
    pins: [
      { number: 1, name: 'D', role: 'Drain (drenador)' },
      { number: 2, name: 'S', role: 'Source (surtidor)' },
      { number: 3, name: 'G', role: 'Gate (compuerta)' },
    ],
    ratings: [
      { label: 'IDSS (rango D)', value: '2,6–6,5 mA' },
      { label: 'Tipo', value: 'Canal N alta Z' },
      { label: 'Equivalencia', value: '2SK30A-Y' },
    ],
    vcfUsage: 'Dos buffers FET laterales de alta impedancia junto a resistencias de 56 kΩ.',
    status: 'INFERIDO',
    cautionNote: 'Verificar en PCB si el encapsulado real es D-S-G (estándar Toshiba) antes de soldar o modelar.',
    equivalentNote: 'Históricamente reemplazado por Toshiba 2SK30A-Y.',
  },
  {
    id: 'uPC1458C',
    model: 'µPC1458C',
    type: 'Doble operacional (dual 741)',
    packageName: 'PDIP-8',
    manufacturerRef: 'NEC',
    pinOrderLabel: 'Vista superior, muesca a la izquierda (pines 1–4 abajo, 5–8 arriba)',
    pins: [
      { number: 1, name: 'OUT A', role: 'Salida IC6 (1/2) — VCF' },
      { number: 2, name: '−IN A', role: 'Entrada inversora IC6 (1/2)' },
      { number: 3, name: '+IN A', role: 'Entrada no inversora IC6 (1/2)' },
      { number: 4, name: 'V−', role: 'Alimentación negativa (−15 V)' },
      { number: 5, name: '+IN B', role: 'Entrada no inversora IC6 (2/2)' },
      { number: 6, name: '−IN B', role: 'Entrada inversora IC6 (2/2)' },
      { number: 7, name: 'OUT B', role: 'Salida IC6 (2/2)' },
      { number: 8, name: 'V+', role: 'Alimentación positiva (+15 V)' },
    ],
    ratings: [
      { label: 'Rieles', value: '±15 V nominales' },
      { label: 'Slew rate típ.', value: '0,5 V/µs' },
      { label: 'GBW típ.', value: '1 MHz' },
      { label: 'Acoplamiento', value: 'Pin a pin con RC1458 / MC1458' },
    ],
    vcfUsage: 'IC6 (1/2): amplificador diferencial de salida (ganancia ≈ 112) y acoplamiento hacia PEAK.',
    status: 'CONFIRMADO',
    cautionNote: 'A diferencia del LM358 de fuente simple, en fuente partida ±15 V el pin 4 DEBE ir a −15 V.',
  },
];

export const COMPONENT_INVENTORY: ComponentRecord[] = [
  { workingId: 'W-IN1', factoryRef: 's/d (pág. 5)', category: 'Entrada', subsystem: 'entrada', valueOrModel: 'Selector exclusivo (VCO / NOISE / AUDIO IN)', sourceRef: 'Owner’s Manual + SM pág. 5', confidence: 'CONFIRMADO', notes: 'Selección exclusiva, no mezcla.' },
  { workingId: 'W-R01', factoryRef: 's/d (trabajo)', category: 'Resistencia', subsystem: 'entrada', valueOrModel: 'Red atenuadora ≈ 1/125', sourceRef: 'Análisis independiente', confidence: 'INFERIDO', notes: 'Reduce ≈8 Vpp a ≈64 mVpp antes del núcleo; valores exactos de divisor pendientes de lectura nítida.' },
  { workingId: 'W-Q1A/B', factoryRef: 's/d (trabajo)', category: 'Transistor bipolar', subsystem: 'nucleo', valueOrModel: 'Par NPN 1 (cand. 2SC536G apareado)', sourceRef: 'Dossier §4.1', confidence: 'INFERIDO', notes: 'Etapa 1 del núcleo de 4 pares.' },
  { workingId: 'W-Q2A/B', factoryRef: 's/d (trabajo)', category: 'Transistor bipolar', subsystem: 'nucleo', valueOrModel: 'Par NPN 2 (cand. 2SC536G apareado)', sourceRef: 'Dossier §4.1', confidence: 'INFERIDO', notes: 'Etapa 2 del núcleo de 4 pares.' },
  { workingId: 'W-Q3A/B', factoryRef: 's/d (trabajo)', category: 'Transistor bipolar', subsystem: 'nucleo', valueOrModel: 'Par NPN 3 (cand. 2SC536G apareado)', sourceRef: 'Dossier §4.1', confidence: 'INFERIDO', notes: 'Etapa 3 del núcleo de 4 pares.' },
  { workingId: 'W-Q4A/B', factoryRef: 's/d (trabajo)', category: 'Transistor bipolar', subsystem: 'nucleo', valueOrModel: 'Par NPN 4 (cand. 2SC536G apareado)', sourceRef: 'Dossier §4.1', confidence: 'INFERIDO', notes: 'Etapa 4 del núcleo de 4 pares.' },
  { workingId: 'W-C1..C4', factoryRef: 's/d (pág. 5)', category: 'Condensador', subsystem: 'nucleo', valueOrModel: '4 × 0,22 µF', polarityNote: 'No polarizado (film)', sourceRef: 'Dossier §4.1', confidence: 'CONFIRMADO', notes: 'Condensadores de integración entre las 4 etapas diferenciales.' },
  { workingId: 'W-R101', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'nucleo', valueOrModel: '150 Ω (ramales centrales)', sourceRef: 'Dossier §4.1', confidence: 'CONFIRMADO', notes: 'Red central de polarización/acoplamiento entre etapas.' },
  { workingId: 'W-R102', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'nucleo', valueOrModel: '220 Ω (superior central)', sourceRef: 'Dossier §4.1', confidence: 'CONFIRMADO', notes: 'Resistencia superior de la red central.' },
  { workingId: 'W-J1', factoryRef: 's/d (trabajo)', category: 'JFET', subsystem: 'nucleo', valueOrModel: '2SK44D (candidato)', sourceRef: 'Dossier §4.1 + Datasheet', confidence: 'INFERIDO', notes: 'Buffer FET lateral izquierdo; verificar asignación exacta de diseño.' },
  { workingId: 'W-J2', factoryRef: 's/d (trabajo)', category: 'JFET', subsystem: 'nucleo', valueOrModel: '2SK44D (candidato)', sourceRef: 'Dossier §4.1 + Datasheet', confidence: 'INFERIDO', notes: 'Buffer FET lateral derecho; verificar asignación exacta de diseño.' },
  { workingId: 'W-R103', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'nucleo', valueOrModel: '56 kΩ (lateral 1)', sourceRef: 'Dossier §4.1', confidence: 'CONFIRMADO', notes: 'Carga/polarización asociada a buffer FET lateral.' },
  { workingId: 'W-R104', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'nucleo', valueOrModel: '56 kΩ (lateral 2)', sourceRef: 'Dossier §4.1', confidence: 'CONFIRMADO', notes: 'Carga/polarización asociada a buffer FET lateral.' },
  { workingId: 'W-Q5', factoryRef: 's/d (pág. 5)', category: 'Transistor bipolar', subsystem: 'diferencial', valueOrModel: '2SC1583 (dual NPN SIP-5)', sourceRef: 'SM págs. 4–5 + Datasheet', confidence: 'CONFIRMADO', notes: 'Par diferencial adicional con emisor compartido interno (pin 3).' },
  { workingId: 'W-R201', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '470 Ω', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Sección diferencial y polarización inferior.' },
  { workingId: 'W-R202', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '470 Ω', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Segunda resistencia de 470 Ω en red inferior.' },
  { workingId: 'W-C201', factoryRef: 's/d (pág. 5)', category: 'Condensador', subsystem: 'diferencial', valueOrModel: '100 µF', polarityNote: 'Electrolítico (verificar polaridad en SM)', sourceRef: 'Dossier §4.2', confidence: 'INFERIDO', notes: 'Desacoplo/estabilización en polarización inferior.' },
  { workingId: 'W-R203', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '1 kΩ', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Red de polarización/escala de corriente inferior.' },
  { workingId: 'W-R204', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '150 kΩ', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Polarización/referencia de base en sección diferencial.' },
  { workingId: 'W-R205', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '390 kΩ', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Red de polarización de corriente.' },
  { workingId: 'W-R206', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'diferencial', valueOrModel: '1,8 kΩ', sourceRef: 'Dossier §4.2', confidence: 'CONFIRMADO', notes: 'Degeneración/polarización inferior.' },
  { workingId: 'IC6-A', factoryRef: 'IC6 (1/2)', category: 'Operacional', subsystem: 'opamp', valueOrModel: 'µPC1458C (sección A: pines 1, 2, 3, 4, 8)', sourceRef: 'SM págs. 4–5 + Datasheet', confidence: 'CONFIRMADO', notes: 'Etapa operacional de salida VCF; alimentación ±15 V en pines 8/4.' },
  { workingId: 'W-R301', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'opamp', valueOrModel: '10 kΩ (entrada/etapa)', sourceRef: 'Dossier §4.3', confidence: 'CONFIRMADO', notes: 'Separar entrada inversora/no inversora antes de cerrar ganancia exacta.' },
  { workingId: 'W-R302', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'opamp', valueOrModel: '10 kΩ (etapa complementaria)', sourceRef: 'Dossier §4.3', confidence: 'CONFIRMADO', notes: 'Par de entrada diferencial IC6 (1/2).' },
  { workingId: 'W-R303', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'opamp', valueOrModel: '560 kΩ (realimentación)', sourceRef: 'Dossier §4.3', confidence: 'CONFIRMADO', notes: 'Realimentación de alta ganancia (contraste: 560k / 5k = 112 o red equivalente).' },
  { workingId: 'W-R304', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'opamp', valueOrModel: '560 kΩ (rama simétrica)', sourceRef: 'Dossier §4.3', confidence: 'CONFIRMADO', notes: 'Confirmar si va de +IN a GND/referencia en el amplificador diferencial.' },
  { workingId: 'W-R305', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'peak', valueOrModel: '150 Ω (conexión/lazo)', sourceRef: 'Dossier §4.3', confidence: 'INFERIDO', notes: 'Valor exacto de inyección al núcleo pendiente de confirmación visual.' },
  { workingId: 'W-VR-PEAK', factoryRef: 'PEAK', category: 'Potenciómetro', subsystem: 'peak', valueOrModel: '100 kΩ', toleranceOrTaper: 'Curva A (log)', sourceRef: 'Dossier §4.3 + SM', confidence: 'CONFIRMADO', notes: 'Control de resonancia; lleva el filtro a autooscilación.' },
  { workingId: 'W-C301', factoryRef: 's/d (pág. 5)', category: 'Condensador', subsystem: 'peak', valueOrModel: '10 µF', polarityNote: 'Electrolítico — polaridad pendiente', sourceRef: 'Dossier §4.3 / §7 / §9', confidence: 'ILEGIBLE', notes: 'Acoplamiento AC en lazo PEAK; polaridad exacta no confirmada.' },
  { workingId: 'W-VR-CUT', factoryRef: 'CUT OFF', category: 'Potenciómetro', subsystem: 'control', valueOrModel: '50 kΩ', toleranceOrTaper: 'Curva B (lin)', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Control principal de frecuencia de corte.' },
  { workingId: 'W-VR-FADJ', factoryRef: 'FILTER ADJ.', category: 'Potenciómetro', subsystem: 'control', valueOrModel: '50 kΩ', toleranceOrTaper: 'Curva A (log)', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Ajuste/seguimiento de filtro.' },
  { workingId: 'W-J-EXP', factoryRef: 'EXP.', category: 'Entrada', subsystem: 'control', valueOrModel: 'Jack entrada expresión / CV', sourceRef: 'Dossier §4.4 + OM', confidence: 'CONFIRMADO', notes: 'Pedal de expresión externo (no confundir con retrofit Kenton).' },
  { workingId: 'W-VR-LFO', factoryRef: 'LFO', category: 'Potenciómetro', subsystem: 'control', valueOrModel: '50 kΩ', toleranceOrTaper: 'Curva A (log)', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Nivel de modulación LFO (0,03–50 Hz) hacia VCF.' },
  { workingId: 'W-VR-ENV', factoryRef: 'ENV', category: 'Potenciómetro', subsystem: 'control', valueOrModel: '50 kΩ', toleranceOrTaper: 'Curva A (log)', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Atenuador/nivel de envolvente en panel.' },
  { workingId: 'W-VR-ENVI', factoryRef: 'ENV I', category: 'Potenciómetro', subsystem: 'control', valueOrModel: '50 kΩ', toleranceOrTaper: 'Curva A (log)', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Modulación ENV I dedicada al VCF.' },
  { workingId: 'W-R401..405', factoryRef: 's/d (pág. 5)', category: 'Resistencia', subsystem: 'control', valueOrModel: '82 kΩ · 47 kΩ · 82 kΩ · 560 kΩ · 100 kΩ', sourceRef: 'Dossier §4.4', confidence: 'CONFIRMADO', notes: 'Red sumadora de CV y escalado; nodo de destino final pendiente de cierre.' },
];

export const TERMINAL_MATRIX: TerminalConnection[] = [
  // Alimentaciones y masa (SM págs. 4–5)
  { id: 'T001', component: 'IC6 (1/2) µPC1458C', factoryRef: 'IC6', terminal: 'Pin 8 (V+)', node: 'N001', subsystem: 'alimentacion', evidence: 'SM pág. 5 + Datasheet µPC1458C', confidence: 'CONFIRMADO' },
  { id: 'T002', component: 'IC6 (1/2) µPC1458C', factoryRef: 'IC6', terminal: 'Pin 4 (V−)', node: 'N002', subsystem: 'alimentacion', evidence: 'SM pág. 5 + Datasheet µPC1458C', confidence: 'CONFIRMADO', rationale: 'Fuente partida ±15 V en Kawai 100F; el pin 4 va a −15 V.' },
  { id: 'T003', component: 'Fuente interna', factoryRef: 'PSU', terminal: '+10 V ref.', node: 'N003', subsystem: 'alimentacion', evidence: 'SM pág. 4–5', confidence: 'CONFIRMADO', rationale: 'Alimenta tope del ladder, cadena divisora 220 Ω + 4×150 Ω + 1 kΩ, CUT OFF y colector 150 kΩ del conversor exp.' },
  { id: 'T004', component: 'Fuente interna', factoryRef: 'PSU', terminal: 'GND', node: 'N000', subsystem: 'alimentacion', evidence: 'SM pág. 5', confidence: 'CONFIRMADO' },

  // Entrada y atenuación (SM pág. 5)
  { id: 'T005', component: 'W-IN1 (Selector fuente)', factoryRef: 'AUDIO/NOISE', terminal: 'Común salida', node: 'N004', subsystem: 'entrada', evidence: 'SM pág. 5 + OM', confidence: 'CONFIRMADO', rationale: 'Selección exclusiva AUDIO IN / VCO / NOISE hacia R_W01A (1 kΩ).' },
  { id: 'T006', component: 'W-R01A (1 kΩ serie)', factoryRef: 's/d (SM pág. 5)', terminal: 'T1 → T2', node: 'N004', subsystem: 'entrada', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Resistencia serie exacta de 1 kΩ desde selector exclusivo.' },
  { id: 'T007', component: 'W-C01 (10 µF acoplo entrada)', factoryRef: 's/d (SM pág. 5)', terminal: '− (arriba) / + (abajo)', node: 'N005', subsystem: 'entrada', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Electrolítico 10 µF: polo (−) hacia divisor 1 kΩ / 1 kΩ (~0 V DC), polo (+) hacia base B1 de 2SC1583 (+5,49 V DC).' },
  { id: 'T008', component: 'W-R01B (1 kΩ a GND)', factoryRef: 's/d (SM pág. 5)', terminal: 'T1 → GND', node: 'N000', subsystem: 'entrada', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Completa el divisor resistivo de entrada junto con W-R01A (1 kΩ) y la impedancia 470 Ω a N_BIAS.' },

  // Núcleo ladder de 4 etapas (8 × 2SC536G + 4 × 0,22 µF electrolíticos + 220 Ω + 4×150 Ω)
  { id: 'T009', component: 'W-Q5A (2SC1583 par entrada)', factoryRef: '2SC1583', terminal: 'Pin 2 (B1)', node: 'N005', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Base izquierda del par diferencial de entrada (2SC1583 está en la base del ladder, no en el conversor exp.).' },
  { id: 'T010', component: 'W-Q5B (2SC1583 par entrada)', factoryRef: '2SC1583', terminal: 'Pin 4 (B2)', node: 'N006', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Base derecha: recibe el retorno AC de PEAK (100K(A) → 10 µF + izquierda) y 470 Ω hacia N_BIAS.' },
  { id: 'T011', component: 'W-Q5 (2SC1583)', factoryRef: '2SC1583', terminal: 'Pin 3 (E común)', node: 'N007', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Emisor común interno conectado a 470 Ω hacia colector del 2SC536G derecho del conversor exponencial.' },
  { id: 'T012', component: 'W-C1 (0,22 µF)', factoryRef: 's/d (SM pág. 5)', terminal: 'T1 (− izq.)', node: 'N008', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Electrolítico 0,22 µF inferior entre colectores 2SC1583 / emisores etapa 1; polaridad (+) a la derecha.' },
  { id: 'T013', component: 'W-C1 (0,22 µF)', factoryRef: 's/d (SM pág. 5)', terminal: 'T2 (+ der.)', node: 'N009', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Unido a colector derecho 2SC1583 y emisor derecho etapa 1 (N009).' },
  { id: 'T014', component: 'W-Q1..Q4 (8 × 2SC536G)', factoryRef: 's/d (SM pág. 4–5)', terminal: 'E / C en cascada', node: 'N010', subsystem: 'nucleo', evidence: 'SM pág. 4 (leyenda NPN) + pág. 5', confidence: 'CONFIRMADO', rationale: 'Cuatro pares verticales NPN 2SC536G (tope conectado directo a +10 V); sin PNP 2SA564R en el VCF.' },
  { id: 'T015', component: 'W-C2 (0,22 µF)', factoryRef: 's/d (SM pág. 5)', terminal: '+ izq. / − der.', node: 'N010', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polarizado entre etapas 1 y 2 (+ izquierda).' },
  { id: 'T016', component: 'W-C3 (0,22 µF)', factoryRef: 's/d (SM pág. 5)', terminal: '− izq. / + der.', node: 'N011', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polarizado entre etapas 2 y 3 (+ derecha).' },
  { id: 'T017', component: 'W-C4 (0,22 µF)', factoryRef: 's/d (SM pág. 5)', terminal: '+ izq. / − der.', node: 'N012', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polarizado entre etapas 3 y 4 (+ izquierda), previo a los seguidores 2SK44D.' },
  { id: 'T018', component: 'W-R101A..D (4 × 150 Ω)', factoryRef: 's/d (SM pág. 5)', terminal: 'Cadena bases ladder', node: 'N008', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: '3×150 Ω verticales entre bases de etapas 4→3→2→1 + 1×150 Ω horizontal desde bases etapa 1 hasta el bus N_BIAS (100 µF + / 1 kΩ GND).' },
  { id: 'T019', component: 'W-R102 (220 Ω)', factoryRef: 's/d (SM pág. 5)', terminal: '+10 V → bases etapa 4', node: 'N012', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Resistor superior del divisor +10 V → 220 Ω → 4×150 Ω → 1 kΩ → GND (fija +8,79/+7,97/+7,14/+6,32/+5,49 V).' },

  // Buffers JFET laterales (2 × 2SK44D, seguidores simétricos sobre etapa 4)
  { id: 'T020', component: 'W-J1 (2SK44D izq.)', factoryRef: 's/d (SM pág. 4–5)', terminal: 'Pin 3 (G)', node: 'N012', subsystem: 'nucleo', evidence: 'SM pág. 4–5 + Datasheet 2SK44D (D-S-G)', confidence: 'CONFIRMADO', rationale: 'Toma la rama izquierda superior (bajo colector +10 V de etapa 4).' },
  { id: 'T021', component: 'W-J1 (2SK44D izq.)', factoryRef: 's/d (SM pág. 5)', terminal: 'Pin 1 (D)', node: 'N001', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Drenador conectado directamente a +15 V.' },
  { id: 'T022', component: 'W-J1 (2SK44D izq.)', factoryRef: 's/d (SM pág. 5)', terminal: 'Pin 2 (S)', node: 'N013', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Salida hacia W-R103 (56 kΩ a GND) y W-R301 (10 kΩ → IC6 pin 2).' },
  { id: 'T023', component: 'W-R103 (56 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'S → GND', node: 'N013', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Carga de surtidor del JFET izquierdo a masa.' },
  { id: 'T024', component: 'W-J2 (2SK44D der.)', factoryRef: 's/d (SM pág. 4–5)', terminal: 'Pin 3 (G)', node: 'N012', subsystem: 'nucleo', evidence: 'SM pág. 4–5 + Datasheet 2SK44D (D-S-G)', confidence: 'CONFIRMADO', rationale: 'Toma la rama derecha simétrica de etapa 4.' },
  { id: 'T025', component: 'W-J2 (2SK44D der.)', factoryRef: 's/d (SM pág. 5)', terminal: 'Pin 1 (D)', node: 'N001', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Drenador conectado directamente a +15 V.' },
  { id: 'T026', component: 'W-J2 (2SK44D der.)', factoryRef: 's/d (SM pág. 5)', terminal: 'Pin 2 (S)', node: 'N014', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Salida hacia W-R104 (56 kΩ a GND) y W-R302 (10 kΩ → IC6 pin 3).' },
  { id: 'T027', component: 'W-R104 (56 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'S → GND', node: 'N014', subsystem: 'nucleo', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Carga de surtidor del JFET derecho a masa.' },

  // Conversor exponencial (2 × 2SC536G) y polarización de bases 2SC1583
  { id: 'T028', component: 'W-Q5A (2SC1583)', factoryRef: '2SC1583', terminal: 'Pin 1 (C1)', node: 'N008', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Colector izquierdo a emisor etapa 1 izq. y placa (−) del 0,22 µF inferior.' },
  { id: 'T029', component: 'W-Q5B (2SC1583)', factoryRef: '2SC1583', terminal: 'Pin 5 (C2)', node: 'N009', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Colector derecho a emisor etapa 1 der. y placa (+) del 0,22 µF inferior.' },
  { id: 'T030', component: 'W-Q5 (2SC1583)', factoryRef: '2SC1583', terminal: 'Pin 3 (E común)', node: 'N007', subsystem: 'diferencial', evidence: 'SM pág. 5 + Datasheet 2SC1583', confidence: 'CONFIRMADO', rationale: 'Emisor compartido unido a resistor de 470 Ω hacia colector de Q_cv2.' },
  { id: 'T031', component: 'W-QCV1 (2SC536G izq.)', factoryRef: 's/d (SM pág. 4–5)', terminal: 'B / E / C', node: 'N020', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Base en N020 (suma CV + 390 kΩ −15 V + 1,8 kΩ tempco GND); emisor a GND; colector a 150 kΩ (+10 V) y base de Q_cv2.' },
  { id: 'T032', component: 'W-QCV2 (2SC536G der.)', factoryRef: 's/d (SM pág. 4–5)', terminal: 'B / E / C', node: 'N016', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Base desde colector Q_cv1; emisor a GND; colector a 470 Ω hacia emisor común 2SC1583 (drena I_ctrl).' },
  { id: 'T033', component: 'W-R201/R202 (2 × 470 Ω)', factoryRef: 's/d (SM pág. 5)', terminal: 'Bases 2SC1583 → N_BIAS', node: 'N015', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Ambos 470 Ω atan B1 y B2 de 2SC1583 al bus N_BIAS (+5,49 V). Un 3.er resistor de 470 Ω va del emisor 2SC1583 al colector Q_cv2.' },
  { id: 'T034', component: 'W-C201 (100 µF)', factoryRef: 's/d (SM pág. 5)', terminal: '+ (N_BIAS) / − (GND)', node: 'N015', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polaridad CONFIRMADA en plano original: (+) arriba en N_BIAS (+5,49 V), (−) abajo a GND.' },
  { id: 'T035', component: 'W-R203 (1 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'N_BIAS → GND', node: 'N015', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Rama inferior del divisor de polarización del ladder (+10 V → 220 Ω → 4×150 Ω → 1 kΩ → GND).' },
  { id: 'T036', component: 'W-R204 (150 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: '+10 V → C(Q_cv1)', node: 'N016', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Carga de colector de Q_cv1 y polarización de base de Q_cv2.' },
  { id: 'T037', component: 'W-R205 (390 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: '−15 V → N020', node: 'N002', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polarización negativa hacia la base de Q_cv1 (junto con tempco 1,8 kΩ).' },
  { id: 'T038', component: 'W-R206 (1,8 kΩ +3300 PPM)', factoryRef: 's/d (SM pág. 5)', terminal: 'N020 → GND', node: 'N020', subsystem: 'diferencial', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Resistor tempco (+3300 PPM/°C) de compensación térmica VBE en la base de Q_cv1.' },

  // Etapa operacional IC6 (1/2) — amplificador diferencial balanceado
  { id: 'T039', component: 'W-R301 (10 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'N013 → −IN A', node: 'N017', subsystem: 'opamp', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Desde surtidor de JFET izquierdo hacia pin 2 (−IN A) de IC6.' },
  { id: 'T040', component: 'W-R302 (10 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'N014 → +IN A', node: 'N018', subsystem: 'opamp', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Desde surtidor de JFET derecho hacia pin 3 (+IN A) de IC6.' },
  { id: 'T041', component: 'IC6 (1/2) µPC1458C', factoryRef: 'IC6', terminal: 'Pin 2 (−IN A)', node: 'N017', subsystem: 'opamp', evidence: 'SM pág. 5 + Datasheet µPC1458C', confidence: 'CONFIRMADO' },
  { id: 'T042', component: 'IC6 (1/2) µPC1458C', factoryRef: 'IC6', terminal: 'Pin 3 (+IN A)', node: 'N018', subsystem: 'opamp', evidence: 'SM pág. 5 + Datasheet µPC1458C', confidence: 'CONFIRMADO' },
  { id: 'T043', component: 'IC6 (1/2) µPC1458C', factoryRef: 'IC6', terminal: 'Pin 1 (OUT A)', node: 'N019', subsystem: 'opamp', evidence: 'SM pág. 5 + Datasheet µPC1458C', confidence: 'CONFIRMADO' },
  { id: 'T044', component: 'W-R303 (560 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: 'OUT A → −IN A', node: 'N019', subsystem: 'opamp', evidence: 'SM pág. 5 + álgebra diferencial', confidence: 'CONFIRMADO', rationale: 'Realimentación exacta 560 kΩ / 10 kΩ = 56 (1/2 × 56 ≡ 1/4 × 112 = 0,224 V/V).' },
  { id: 'T045', component: 'W-R304 (560 kΩ)', factoryRef: 's/d (SM pág. 5)', terminal: '+IN A → GND', node: 'N018', subsystem: 'opamp', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Rama simétrica de balance diferencial a masa.' },

  // Realimentación PEAK (reóstato en serie — sin terminal a masa)
  { id: 'T046', component: 'W-VR-PEAK (100 kΩ A)', factoryRef: 'PEAK', terminal: 'Term. 1 + cursor (reóstato)', node: 'N019', subsystem: 'peak', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Cableado como resistencia variable de 2 terminales en serie con C301 (no como divisor a masa).' },
  { id: 'T047', component: 'W-VR-PEAK (100 kΩ A)', factoryRef: 'PEAK', terminal: 'Term. 2 (salida serie)', node: 'N021', subsystem: 'peak', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Directo al polo (−) del electrolítico de 10 µF.' },
  { id: 'T048', component: 'W-VR-PEAK (100 kΩ A)', factoryRef: 'PEAK', terminal: 'Cierre residual en mínimo', node: 'N006', subsystem: 'peak', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Confirmado: no hay conexión a GND; al mínimo quedan 100 kΩ en serie sobre los 470 Ω de base, explicando la resonancia residual.' },
  { id: 'T049', component: 'W-C301 (10 µF)', factoryRef: 's/d (SM pág. 5)', terminal: '+ (izq. N006) / − (der. N021)', node: 'N021', subsystem: 'peak', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Polaridad CONFIRMADA en plano original: (+) a la izquierda hacia base B2 de 2SC1583 (+5,49 V), (−) a la derecha hacia PEAK (~0 V).' },
  { id: 'T050', component: 'W-R101D (150 Ω horizontal)', factoryRef: 's/d (SM pág. 5)', terminal: 'Bases etapa 1 → N_BIAS', node: 'N015', subsystem: 'peak', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Corrección clave sobre dossier previo: el 150 Ω horizontal cierra el divisor central hacia N_BIAS, no está en serie en la rama de realimentación PEAK.' },

  // Matriz sumadora CUT OFF y modulaciones (todas convergen en N020)
  { id: 'T051', component: 'W-VR-CUT (50 kΩ B + 82 kΩ 1%)', factoryRef: 'CUT OFF', terminal: 'Cursor → 82 kΩ 1%', node: 'N020', subsystem: 'control', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Potenciómetro alimentado entre +10 V y GND sumando hacia N020 vía 82 kΩ 1%.' },
  { id: 'T052', component: 'W-VR-FADJ (50 kΩ trimmer + 47 kΩ 1%)', factoryRef: 'Filter ADJ.', terminal: 'K.CV → 50 kΩ → 47 kΩ 1%', node: 'N020', subsystem: 'control', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Seguimiento de teclado (K.CV) hacia N020 vía 47 kΩ 1%.' },
  { id: 'T053', component: 'W-J-EXP / VCO→VCF (50 kΩ A + 82 kΩ)', factoryRef: 'EXP.', terminal: 'Selector Saw/Sq/EXP → 82 kΩ', node: 'N020', subsystem: 'control', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Conmutador exclusivo sierra/cuadrada/EXP. hacia N020 vía 82 kΩ.' },
  { id: 'T054', component: 'W-VR-LFO (50 kΩ A + 82 kΩ)', factoryRef: 'LFO', terminal: 'Cursor → 82 kΩ', node: 'N020', subsystem: 'control', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'Modulación LFO hacia N020 vía 82 kΩ.' },
  { id: 'T055', component: 'W-VR-ENVI (50 kΩ A + 100 kΩ)', factoryRef: 'ENV I', terminal: 'Cursor → 100 kΩ', node: 'N020', subsystem: 'control', evidence: 'SM pág. 5 (lectura directa)', confidence: 'CONFIRMADO', rationale: 'ENV I hacia N020 vía 100 kΩ. (La resistencia de 560 kΩ pertenece al ENV del VCO, no al VCF.)' },
];

export const NODE_MAP: NodeRecord[] = [
  { id: 'N000', label: 'GND (Masa)', kind: 'masa', subsystem: 'alimentacion', terminals: ['PSU GND', 'W-R01B (1 kΩ)', 'W-R103/104 (56 kΩ)', 'W-R203 (1 kΩ)', 'W-C201 (−)', 'W-R206 (1,8 kΩ)', 'W-R304 (560 kΩ)'], voltageEstimate: '0,00 V', description: 'Referencia común de señal y polarización confirmada en SM pág. 5.', confidence: 'CONFIRMADO' },
  { id: 'N001', label: 'Riel +15 V', kind: 'alimentación', subsystem: 'alimentacion', terminals: ['IC6 pin 8', 'W-J1 D', 'W-J2 D'], voltageEstimate: '+15,0 V', description: 'Alimentación positiva de µPC1458C y drenadores de ambos JFET 2SK44D.', confidence: 'CONFIRMADO' },
  { id: 'N002', label: 'Riel −15 V', kind: 'alimentación', subsystem: 'alimentacion', terminals: ['IC6 pin 4', 'W-R205 (390 kΩ)'], voltageEstimate: '−15,0 V', description: 'Alimentación negativa de IC6 y polarización del conversor exponencial (390 kΩ).', confidence: 'CONFIRMADO' },
  { id: 'N003', label: 'Riel +10 V', kind: 'alimentación', subsystem: 'alimentacion', terminals: ['Tope ladder', 'W-R102 (220 Ω)', 'CUT OFF pot', 'W-R204 (150 kΩ)'], voltageEstimate: '+10,0 V', description: 'Alimenta colectores superiores del ladder, cadena divisora de bases, CUT OFF y conversor exp.', confidence: 'CONFIRMADO' },
  { id: 'N004', label: 'Entrada VCF (pre-atenuación)', kind: 'externa', subsystem: 'entrada', terminals: ['AUDIO/NOISE sw', 'W-R01A (1 kΩ)'], voltageEstimate: '≈8 Vpp AC', description: 'Señal exclusiva de VCO, NOISE o AUDIO INPUT.', confidence: 'CONFIRMADO' },
  { id: 'N005', label: 'Base B1 de 2SC1583 (entrada +)', kind: 'unión', subsystem: 'entrada', terminals: ['W-C01 (10 µF +)', 'W-Q5A B1', '470 Ω → N_BIAS'], voltageEstimate: '+5,49 V DC + señal AC', description: 'Base izquierda del par diferencial de entrada 2SC1583.', confidence: 'CONFIRMADO' },
  { id: 'N006', label: 'Base B2 de 2SC1583 (PEAK −)', kind: 'unión', subsystem: 'peak', terminals: ['W-C301 (10 µF +)', 'W-Q5B B2', '470 Ω → N_BIAS'], voltageEstimate: '+5,49 V DC + AC realim.', description: 'Retorno de realimentación positiva PEAK en fase invertida.', confidence: 'CONFIRMADO' },
  { id: 'N007', label: 'Emisor común 2SC1583', kind: 'unión', subsystem: 'diferencial', terminals: ['W-Q5 pin 3 (E)', '470 Ω → C(Q_cv2)'], voltageEstimate: '≈+4,85 V DC / I_ctrl', description: 'Cola de corriente del par diferencial de entrada controlada por el conversor exp.', confidence: 'CONFIRMADO' },
  { id: 'N008', label: 'Base/colector etapa 1 izq.', kind: 'unión', subsystem: 'nucleo', terminals: ['W-Q5A C1', 'W-C1 (−)', 'Etapa 1 E izq.'], voltageEstimate: '≈+5,7 V DC', description: 'Unión entre colector izquierdo 2SC1583, emisor etapa 1 izq. y placa (−) del 0,22 µF inferior.', confidence: 'CONFIRMADO' },
  { id: 'N009', label: 'Colector/emisor etapa 1 der.', kind: 'unión', subsystem: 'nucleo', terminals: ['W-Q5B C2', 'W-C1 (+)', 'Etapa 1 E der.'], voltageEstimate: '≈+5,7 V DC', description: 'Unión complementaria derecha; el 150 Ω horizontal cruza SIN unión hacia N_BIAS.', confidence: 'CONFIRMADO' },
  { id: 'N010', label: 'Etapa 2 (0,22 µF + izq.)', kind: 'unión', subsystem: 'nucleo', terminals: ['Etapas 1/2', 'W-C2 (0,22 µF)'], voltageEstimate: 'Bias + señal', description: 'Segunda etapa integradora con 150 Ω en divisor central de bases (+7,14 V).', confidence: 'CONFIRMADO' },
  { id: 'N011', label: 'Etapa 3 (0,22 µF + der.)', kind: 'unión', subsystem: 'nucleo', terminals: ['Etapas 2/3', 'W-C3 (0,22 µF)'], voltageEstimate: 'Bias + señal', description: 'Tercera etapa integradora con 150 Ω en divisor central de bases (+7,97 V).', confidence: 'CONFIRMADO' },
  { id: 'N012', label: 'Etapa 4 superior (+/−)', kind: 'unión', subsystem: 'nucleo', terminals: ['W-C4 (+ izq.)', 'W-R102 (220 Ω)', 'W-J1 G', 'W-J2 G'], voltageEstimate: '≈+8,8 V DC + dif. AC', description: 'Tope diferencial de 4 polos que excita ambos JFET 2SK44D simétricos.', confidence: 'CONFIRMADO' },
  { id: 'N013', label: 'Salida follower JFET izq.', kind: 'unión', subsystem: 'nucleo', terminals: ['W-J1 S', 'W-R103 (56 kΩ)', 'W-R301 (10 kΩ)'], voltageEstimate: 'Alta Z → baja Z', description: 'Hacia pin 2 (−IN A) de IC6.', confidence: 'CONFIRMADO' },
  { id: 'N014', label: 'Salida follower JFET der.', kind: 'unión', subsystem: 'nucleo', terminals: ['W-J2 S', 'W-R104 (56 kΩ)', 'W-R302 (10 kΩ)'], voltageEstimate: 'Alta Z → baja Z', description: 'Hacia pin 3 (+IN A) de IC6.', confidence: 'CONFIRMADO' },
  { id: 'N015', label: 'Bus DC de bias (N_BIAS)', kind: 'unión', subsystem: 'diferencial', terminals: ['100 µF (+)', '1 kΩ GND', '470 Ω B1', '470 Ω B2', '150 Ω horiz.'], voltageEstimate: '+5,49 V DC', description: 'Fijado por +10 V × 1 kΩ / (220+600+1000 Ω) y desacoplado por 100 µF (+) a masa.', confidence: 'CONFIRMADO' },
  { id: 'N016', label: 'Colector Q_cv1 / Base Q_cv2', kind: 'unión', subsystem: 'diferencial', terminals: ['W-QCV1 C', 'W-R204 (150 kΩ)', 'W-QCV2 B'], voltageEstimate: '≈+0,6 V DC', description: 'Segunda etapa del par exponencial de dos transistores NPN 2SC536G.', confidence: 'CONFIRMADO' },
  { id: 'N017', label: 'Nodo inversor IC6', kind: 'interno op-amp', subsystem: 'opamp', terminals: ['IC6 pin 2', 'W-R301 (10 kΩ)', 'W-R303 (560 kΩ)'], voltageEstimate: 'Tierra virtual dif.', description: 'Entrada inversora del amplificador diferencial de salida.', confidence: 'CONFIRMADO' },
  { id: 'N018', label: 'Nodo no inversor IC6', kind: 'interno op-amp', subsystem: 'opamp', terminals: ['IC6 pin 3', 'W-R302 (10 kΩ)', 'W-R304 (560 kΩ)'], voltageEstimate: '≈0 V (referencia)', description: 'Entrada no inversora balanceada a GND vía 560 kΩ.', confidence: 'CONFIRMADO' },
  { id: 'N019', label: 'Salida VCF (IC6 OUT A)', kind: 'externa', subsystem: 'opamp', terminals: ['IC6 pin 1', 'W-R303 (560 kΩ)', 'PEAK 100K(A)', '→ VCA'], voltageEstimate: '≈1,79 Vpp (0,224 × 8 Vpp)', description: 'Salida hacia VCA y derivación directa al reóstato PEAK.', confidence: 'CONFIRMADO' },
  { id: 'N020', label: 'Nodo suma CV (base Q_cv1)', kind: 'control', subsystem: 'control', terminals: ['47k 1% F.ADJ', '82k 1% CUT', '82k LFO', '100k ENV I', '82k EXP/VCO', '390k −15V', '1,8k tempco'], voltageEstimate: 'CV exponencial', description: 'Único nodo sumador exacto confirmado en SM pág. 5.', confidence: 'CONFIRMADO' },
  { id: 'N021', label: 'PEAK → C301 (10 µF −)', kind: 'unión', subsystem: 'peak', terminals: ['PEAK 100K(A) T2', 'W-C301 (−)'], voltageEstimate: 'AC realimentada (~0 V DC)', description: 'Acoplado por 10 µF (+ hacia B2 +5,49 V, − hacia PEAK ~0 V).', confidence: 'CONFIRMADO' },
  { id: 'N022', label: 'Conmutador Saw / Sq / EXP', kind: 'control', subsystem: 'control', terminals: ['Selector VCO/EXP', '50 kΩ(A)', '82 kΩ → N020'], voltageEstimate: 'CV/FM variable', description: 'Inyección exclusiva de sierra, cuadrada o pedal EXP hacia N020.', confidence: 'CONFIRMADO' },
];

export const DISCREPANCIES: DiscrepancyItem[] = [
  {
    id: 'DISC-01',
    topic: 'Designadores de fábrica (SM págs. 4–5)',
    severity: 'Control',
    status: 'Documentada',
    sourcesCompared: 'Kawai 100F Service Manual págs. 4–5',
    finding: 'Confirmado en el PDF oficial: el plano original NO imprime designadores individuales Qxx/Rxx en el bloque VCF (solo IC6 y leyenda general: NPN = 2SC536G, PNP = 2SA564R, JFET = 2SK44D, dual NPN = 2SC1583, op-amp = µPC1458C).',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-02',
    topic: 'Pinout 2SK44D (D-S-G frente a D-G-S)',
    severity: 'Alta',
    status: 'Documentada',
    sourcesCompared: 'Datasheet Toshiba 2SK44D / 2SK30A-Y vs SM pág. 4',
    finding: 'Los JFET TO-92 Toshiba siguen orden D–S–G (frente plano). Confirmado el uso de 2×2SK44D como seguidores simétricos en el tope del ladder.',
    requiredVerification: 'Cerrada por fuente primaria y datasheet.',
  },
  {
    id: 'DISC-03',
    topic: 'Alimentación pin 4 de µPC1458C (V− vs GND)',
    severity: 'Alta',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 + Datasheet NEC µPC1458C',
    finding: 'Fuente partida ±15 V: pin 4 = −15 V y pin 8 = +15 V.',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-04',
    topic: 'Presencia de 2SA564R en el VCF',
    severity: 'Media',
    status: 'Documentada',
    sourcesCompared: 'SM págs. 4–5 (leyenda y símbolos)',
    finding: 'Resuelta en plano nítido: NO existe ningún PNP 2SA564R en el bloque VCF. Los 8 transistores del ladder y los 2 del conversor exponencial son todos NPN 2SC536G, más el par dual NPN 2SC1583.',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-05',
    topic: 'Topología exacta del núcleo (ladder de 4 etapas + 2SC1583 abajo)',
    severity: 'Alta',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 (zoom 300/450 DPI)',
    finding: 'Confirmado: 4 pares NPN 2SC536G apilados bajo +10 V con 4 electrolíticos 0,22 µF de polaridad alternada (+ der / + izq / + der / + izq), divisor central de bases 220 Ω + 4×150 Ω + 1 kΩ y par dual 2SC1583 en la base del ladder.',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-06',
    topic: 'Función de ambos buffers JFET 2SK44D (56 kΩ)',
    severity: 'Media',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 (zoom 300 DPI)',
    finding: 'Confirmado: seguidores de surtidor simétricos (D = +15 V, G = etapa 4, S = 56 kΩ GND + 10 kΩ → IC6 pines 2 y 3).',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-07',
    topic: 'Rol real de 2SC1583 y conversor exponencial inferior',
    severity: 'Alta',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 (zoom 450 DPI) vs dossier previo',
    finding: 'Corrección clave: el 2SC1583 es el par diferencial de entrada (no el conversor exp.). El conversor exp. son 2×2SC536G: Q_cv1 (B = N020 con 390 kΩ −15 V y 1,8 kΩ +3300 PPM GND; C = 150 kΩ +10 V) excita a Q_cv2 (C → 470 Ω → E común 2SC1583).',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-08',
    topic: 'Camino exacto de PEAK, polaridad 10 µF y resonancia residual',
    severity: 'Alta',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 (zoom 450 DPI)',
    finding: 'Resuelta totalmente: PEAK 100K(A) es un reóstato serie de 2 terminales (SIN toma a GND) desde IC6 pin 1 hacia 10 µF (− derecha / + izquierda) → B2 de 2SC1583 (470 Ω → N_BIAS). Al mínimo quedan 100 kΩ sobre 470 Ω, explicando la resonancia residual. C201 (100 µF) lleva (+) arriba en N_BIAS (+5,49 V) y (−) a GND.',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-09',
    topic: 'Reconciliación algebraica de ganancia 112 vs 56 en IC6 (1/2)',
    severity: 'Media',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 + análisis indep.',
    finding: 'Confirmados 10 kΩ y 560 kΩ en las dos ramas de IC6 (1/2): ganancia diferencial exacta = 56. Además (1/125) × (1/2) × 56 ≡ (1/125) × (1/4) × 112 ≡ 0,224 V/V.',
    requiredVerification: 'Cerrada por fuente primaria y álgebra.',
  },
  {
    id: 'DISC-10',
    topic: 'Asignación exacta de resistencias en la matriz CV (N020)',
    severity: 'Media',
    status: 'Documentada',
    sourcesCompared: 'SM pág. 5 (zoom 300 DPI)',
    finding: 'Todos convergen en N020 (base Q_cv1): Filter ADJ. 50 kΩ → 47 kΩ 1%; CUT OFF 50 kΩ(B) → 82 kΩ 1%; LFO 50 kΩ(A) → 82 kΩ; ENV I 50 kΩ(A) → 100 kΩ; EXP/VCO 50 kΩ(A) → 82 kΩ. (560 kΩ corresponde al ENV del VCO, no del VCF.)',
    requiredVerification: 'Cerrada por fuente primaria.',
  },
  {
    id: 'DISC-11',
    topic: 'Variantes Kawai 100F vs Teisco S-100F',
    severity: 'Control',
    status: 'Documentada',
    sourcesCompared: 'Kawai SM vs Teisco S-100F',
    finding: 'Comercializados bajo ambas marcas (Teisco en Japón, Kawai exportación) sobre la misma arquitectura PCB SYN-11.',
    requiredVerification: 'Cerrada como nota histórica.',
  },
  {
    id: 'DISC-12',
    topic: 'Exclusión de mods externas: Kenton CV/Gate y R = 470 Ω',
    severity: 'Control',
    status: 'Excluida del original',
    sourcesCompared: 'Kenton docs + asahi-net.or.jp',
    finding: 'Ni la interfaz Kenton ni la mod experimental de 470 Ω para reducir la resonancia residual forman parte del circuito de fábrica (la R = 470 Ω se mantiene solo como comparación opcional en el banco DSP).',
    requiredVerification: 'Aislada del esquema original.',
  },
];

export const RAIL_BUDGET: RailBudgetItem[] = [
  {
    rail: '+15 V',
    nominalVoltage: '+15,0 V DC',
    confirmedConsumers: 'IC6 (µPC1458C) pin 8 (V+) · Drains de ambos 2SK44D (W-J1, W-J2)',
    inferredConsumers: 'Ninguno en el bloque VCF (verificado en SM pág. 5)',
    missingData: 'Corriente de reposo exacta en mA y desacoplo local en PCB',
    confidence: 'CONFIRMADO',
  },
  {
    rail: '−15 V',
    nominalVoltage: '−15,0 V DC',
    confirmedConsumers: 'IC6 (µPC1458C) pin 4 (V−) · Resistencia 390 kΩ de polarización del conversor CV (N020)',
    inferredConsumers: 'Ninguno en el bloque VCF (verificado en SM pág. 5)',
    missingData: 'Medición real en banco del rizado y tensión exacta en emisor de 2SC1583 pin 3',
    confidence: 'CONFIRMADO',
  },
  {
    rail: '+10 V',
    nominalVoltage: '+10,0 V DC',
    confirmedConsumers: 'Colectores etapa 4 del ladder · Divisor de bases (220 Ω + 4×150 Ω + 1 kΩ → +5,49 V) · 150 kΩ colector Q_cv1 · Potenciómetro CUT OFF 50 kΩ(B)',
    inferredConsumers: 'Ninguno en el bloque VCF (verificado en SM pág. 5)',
    missingData: 'Deriva térmica real y tolerancia de regulación en la unidad física',
    confidence: 'CONFIRMADO',
  },
  {
    rail: 'GND',
    nominalVoltage: '0,00 V',
    confirmedConsumers: 'Divisor entrada (1 kΩ) · Cargas 2SK44D (56 kΩ ×2) · Referencia IC6 pin 3 (560 kΩ) · Divisor bases (1 kΩ // 100 µF −) · Emisores Q_cv1/Q_cv2 · Tempco 1,8 kΩ · Extremo frío CUT OFF',
    inferredConsumers: 'Confirmado: PEAK 100K(A) NO tiene terminal conectado a GND',
    missingData: 'Recorrido físico de masa de señal vs masa de alimentación en chasis',
    confidence: 'CONFIRMADO',
  },
];

export const SPICE_NETLIST_TEXT = `* ============================================================
* KAWAI 100F / TEISCO S-100F — NETLIST VCF (VERIFICADA SM pág. 4-5)
* Fuente primaria: Kawai-100F-Service-Manual.pdf (PCB SYN-11)
* Excluidos: kit Kenton CV/Gate y mod experimental R=470 ohm.
* ============================================================

* --- ALIMENTACIONES ---
VPOS N001 N000 DC 15.0        ; +15 V (IC6 pin 8, 2SK44D drains)
VNEG N002 N000 DC -15.0       ; -15 V (IC6 pin 4, 390k CV bias)
V10  N003 N000 DC 10.0        ; +10 V (tope ladder, divisor, CUT OFF, 150k)

* --- ENTRADA EXCLUSIVA (AUDIO | NOISE) ---
R_W01A N004 N004B 1k
R_W01B N004B N000 1k
C_W01  N005 N004B 10u         ; electrolitico (+ abajo N005, - arriba N004B)

* --- DIVISOR CENTRAL DE BASES LADDER (+10V -> +5.49V N_BIAS) ---
R_B4   N003 NB4 220
R_B3   NB4  NB3 150
R_B2   NB3  NB2 150
R_B1   NB2  NB1 150
R_BH   NB1  N015 150          ; 150 ohm horizontal hacia N_BIAS
R_BG   N015 N000 1k
C_W201 N015 N000 100u         ; electrolitico (+ en N015 N_BIAS, - GND)

* --- PAR DIFERENCIAL DE ENTRADA 2SC1583 (base del ladder) ---
R_INB1 N005 N015 470
R_INB2 N006 N015 470
Q_W5A  N008 N005 N007 Q2SC1583 ; pin 1=C1 2=B1 3=E
Q_W5B  N009 N006 N007 Q2SC1583 ; pin 5=C2 4=B2 3=E

* --- CONVERSOR EXPONENCIAL (2 x 2SC536G + tempco +3300 PPM) ---
R_W205 N002 N020 390k         ; -15 V -> N020
R_W206 N020 N000 1.8k         ; TEMPCO +3300 PPM/C
R_W204 N003 N016 150k         ; +10 V -> colector Q_CV1
Q_CV1  N016 N020 N000 Q2SC536G
Q_CV2  NTIL N016 N000 Q2SC536G
R_TAIL N007 NTIL 470          ; E comun 2SC1583 -> Q_CV2 C

* --- LADDER 4 ETAPAS (8 x 2SC536G + 4 x 0.22u electroliticos) ---
C_W1   N009 N008 0.22u        ; + derecha (N009)
C_W2   N10L N10R 0.22u        ; + izquierda
C_W3   N11R N11L 0.22u        ; + derecha
C_W4   N12L N12R 0.22u        ; + izquierda (etapa 4 hacia JFET)

* --- BUFFERS JFET LATERALES (2 x 2SK44D, D=1 S=2 G=3) ---
J_W1   N001 N013 N12L J2SK44D
R_W103 N013 N000 56k
J_W2   N001 N014 N12R J2SK44D
R_W104 N014 N000 56k

* --- ETAPA OPERACIONAL IC6 (1/2) uPC1458C (PDIP-8) ---
R_W301 N013 N017 10k
R_W302 N014 N018 10k
R_W303 N019 N017 560k         ; G_diff = 560k/10k = 56 (0.224 total)
R_W304 N018 N000 560k
X_IC6A N018 N017 N001 N002 N019 uPC1458C

* --- REALIMENTACION PEAK (reostato serie, sin terminal a GND) ---
R_PEAK N019 N021 100k         ; 100K(A) reostato 2 terminales
C_W301 N006 N021 10u          ; electrolitico (+ izq. N006, - der. N021)

* --- MATRIZ SUMADORA CV HACIA N020 ---
* Filter ADJ 50k  -> 47k 1% -> N020
* CUT OFF 50k(B)  -> 82k 1% -> N020 (+10 V a GND)
* LFO 50k(A)      -> 82k    -> N020
* ENV I 50k(A)    -> 100k   -> N020
* EXP/VCO 50k(A)  -> 82k    -> N020
.END
`;

export function generateTerminalMatrixCsv(): string {
  const header = ['ID', 'Componente', 'Ref_Fabrica', 'Terminal', 'Nodo', 'Subsistema', 'Evidencia', 'Confianza', 'Fundamento'];
  const rows = TERMINAL_MATRIX.map((r) => [
    r.id,
    r.component,
    r.factoryRef,
    r.terminal,
    r.node,
    SUBSYSTEM_LABELS[r.subsystem],
    r.evidence,
    r.confidence,
    r.rationale ?? '',
  ]);
  const esc = (v: string) => `"${v.replaceAll('"', '""')}"`;
  return [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export function generateMarkdownReport(): string {
  const confirmed = TERMINAL_MATRIX.filter((t) => t.confidence === 'CONFIRMADO').length;
  const inferred = TERMINAL_MATRIX.filter((t) => t.confidence === 'INFERIDO').length;
  const illegible = TERMINAL_MATRIX.filter((t) => t.confidence === 'ILEGIBLE').length;

  return `# Kawai 100F / Teisco S-100F — Informe de reconstrucción VCF

Estado de la matriz de terminales: ${confirmed} CONFIRMADO · ${inferred} INFERIDO · ${illegible} ILEGIBLE (total: ${TERMINAL_MATRIX.length} entradas).

## 1. Principio de integridad documental
- Se separan referencias de fábrica verificadas (IC6) de identificadores de trabajo (W-*).
- La modificación externa Kenton (CV/Gate) y la resistencia experimental de 470 Ω NO se incorporan al circuito original.
- El rango 16 Hz–32 kHz figura como especificación documental, no como curva medida.

## 2. Clasificación de evidencia (A–E)
${EVIDENCE_CLASSIFICATION.map((e) => `- **${e.group}. ${e.item}**: ${e.valueOrFact} (${e.source})`).join('\n')}

## 3. Verificación cuantitativa independiente
- Entrada: 8 Vpp
- Atenuación previa: 1/125 → 64 mVpp
- Ganancia núcleo / IC6 (1/2): (1/2) × 56 ≡ (1/4) × 112 → 1,792 Vpp
- Gtotal = (1/125) × (1/2) × 56 = 0,224 V/V (DISC-09 resuelta: 560 kΩ / 10 kΩ = 56).

## 4. Discrepancias documentadas / excluidas (0 abiertas)
${DISCREPANCIES.map((d) => `- **${d.id} (${d.severity} / ${d.status}) — ${d.topic}**: ${d.finding}`).join('\n')}

## 5. Netlist de trabajo
\`\`\`spice
${SPICE_NETLIST_TEXT}
\`\`\`
`;
}
