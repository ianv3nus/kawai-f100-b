import { useEffect, useMemo, useState } from 'react';
import { Search, Copy, Check, Download } from 'lucide-react';
import {
  COMPONENT_INVENTORY,
  DISCREPANCIES,
  NODE_MAP,
  SPICE_NETLIST_TEXT,
  SUBSYSTEM_LABELS,
  TERMINAL_MATRIX,
  type ConfidenceLevel,
  type SubsystemId,
} from '../data/kawai100fData';
import { ConfidenceText } from './ConfidenceText';

type SubTab = 'terminales' | 'nodos' | 'inventario' | 'netlist' | 'discrepancias';

const STORAGE_NOTES_KEY = 'kawai100f_terminal_notes_v1';

function downloadText(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function NetlistView() {
  const [subTab, setSubTab] = useState<SubTab>('terminales');
  const [query, setQuery] = useState('');
  const [confFilter, setConfFilter] = useState<'ALL' | ConfidenceLevel>('ALL');
  const [subFilter, setSubFilter] = useState<'ALL' | SubsystemId>('ALL');
  const [copiedNetlist, setCopiedNetlist] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_NOTES_KEY);
      if (saved) setNotes(JSON.parse(saved));
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveNote = (id: string) => {
    const next = { ...notes, [id]: draftNote.trim() };
    if (!next[id]) delete next[id];
    setNotes(next);
    setEditingNoteId(null);
    try {
      window.localStorage.setItem(STORAGE_NOTES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const q = query.trim().toLowerCase();

  const filteredTerminals = useMemo(
    () =>
      TERMINAL_MATRIX.filter((t) => {
        if (confFilter !== 'ALL' && t.confidence !== confFilter) return false;
        if (subFilter !== 'ALL' && t.subsystem !== subFilter) return false;
        if (!q) return true;
        return (
          t.component.toLowerCase().includes(q) ||
          t.terminal.toLowerCase().includes(q) ||
          t.node.toLowerCase().includes(q) ||
          t.evidence.toLowerCase().includes(q) ||
          (t.rationale?.toLowerCase().includes(q) ?? false)
        );
      }),
    [confFilter, subFilter, q]
  );

  const filteredNodes = useMemo(
    () =>
      NODE_MAP.filter((n) => {
        if (confFilter !== 'ALL' && n.confidence !== confFilter) return false;
        if (subFilter !== 'ALL' && n.subsystem !== subFilter) return false;
        if (!q) return true;
        return (
          n.id.toLowerCase().includes(q) ||
          n.label.toLowerCase().includes(q) ||
          n.description.toLowerCase().includes(q) ||
          n.terminals.some((tm) => tm.toLowerCase().includes(q))
        );
      }),
    [confFilter, subFilter, q]
  );

  const filteredInventory = useMemo(
    () =>
      COMPONENT_INVENTORY.filter((c) => {
        if (confFilter !== 'ALL' && c.confidence !== confFilter) return false;
        if (subFilter !== 'ALL' && c.subsystem !== subFilter) return false;
        if (!q) return true;
        return (
          c.workingId.toLowerCase().includes(q) ||
          c.valueOrModel.toLowerCase().includes(q) ||
          c.notes.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }),
    [confFilter, subFilter, q]
  );

  const filteredDiscrepancies = useMemo(
    () =>
      DISCREPANCIES.filter((d) => {
        if (!q) return true;
        return (
          d.id.toLowerCase().includes(q) ||
          d.topic.toLowerCase().includes(q) ||
          d.finding.toLowerCase().includes(q) ||
          d.requiredVerification.toLowerCase().includes(q)
        );
      }),
    [q]
  );

  const copyNetlist = async () => {
    try {
      await navigator.clipboard.writeText(SPICE_NETLIST_TEXT);
      setCopiedNetlist(true);
      window.setTimeout(() => setCopiedNetlist(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#242C38] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#E8ECF2]">Matriz de terminales, nodos y netlist</h1>
          <p className="text-sm text-[#9AA5B4] mt-1">
            Registro verificable con referencias de trabajo (W-*) diferenciadas de las de fábrica (IC6). Podés añadir notas de banco locales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14181F] border border-[#242C38] rounded-md">
          {([
            ['terminales', 'Terminales'],
            ['nodos', 'Mapa de nodos'],
            ['inventario', 'Inventario'],
            ['netlist', 'Netlist SPICE'],
            ['discrepancias', 'Discrepancias'],
          ] as [SubTab, string][]).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subTab === id ? 'bg-[#D98A2B] text-[#0D1014]' : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters bar (hidden on netlist view) */}
      {subTab !== 'netlist' && (
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6D7888] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar componente, nodo (N019), pin o evidencia..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#14181F] border border-[#242C38] rounded-md text-[#E8ECF2] placeholder:text-[#6D7888] focus:border-[#D98A2B] focus:outline-none"
            />
          </div>

          {subTab !== 'discrepancias' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subFilter}
                onChange={(e) => setSubFilter(e.target.value as 'ALL' | SubsystemId)}
                aria-label="Filtrar por subsistema"
                className="px-3 py-2 text-xs bg-[#14181F] border border-[#242C38] rounded-md text-[#E8ECF2] focus:border-[#D98A2B] focus:outline-none"
              >
                <option value="ALL">Todos los subsistemas</option>
                {(Object.keys(SUBSYSTEM_LABELS) as SubsystemId[]).map((sid) => (
                  <option key={sid} value={sid}>{SUBSYSTEM_LABELS[sid]}</option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-[#14181F] border border-[#242C38] rounded-md">
                {(['ALL', 'CONFIRMADO', 'INFERIDO', 'ILEGIBLE'] as const).map((cf) => (
                  <button
                    key={cf}
                    onClick={() => setConfFilter(cf)}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      confFilter === cf ? 'bg-[#28313E] text-[#E8ECF2]' : 'text-[#9AA5B4] hover:text-[#E8ECF2]'
                    }`}
                  >
                    {cf === 'ALL' ? 'Todos' : cf}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SubTab: Terminales */}
      {subTab === 'terminales' && (
        <div className="overflow-x-auto border border-[#242C38] rounded-lg bg-[#14181F]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#242C38] text-xs font-mono text-[#9AA5B4]">
                <th className="py-3 px-4 font-medium">Componente</th>
                <th className="py-3 px-4 font-medium">Terminal</th>
                <th className="py-3 px-4 font-medium">Nodo</th>
                <th className="py-3 px-4 font-medium">Evidencia</th>
                <th className="py-3 px-4 font-medium">Confianza</th>
                <th className="py-3 px-4 font-medium">Nota / fundamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242C38] text-xs">
              {filteredTerminals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#9AA5B4]">
                    Sin resultados para el filtro actual.
                  </td>
                </tr>
              ) : (
                filteredTerminals.map((row) => (
                  <tr key={row.id} className="hover:bg-[#1A2029]/70 transition-colors">
                    <td className="py-3 px-4 font-medium text-[#E8ECF2] align-top whitespace-nowrap">
                      {row.component}
                      <span className="block font-mono text-[10px] text-[#6D7888] mt-0.5">
                        Ref. fábrica: {row.factoryRef}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#E8ECF2] align-top whitespace-nowrap">{row.terminal}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#D98A2B] align-top whitespace-nowrap">{row.node}</td>
                    <td className="py-3 px-4 text-[#9AA5B4] align-top max-w-[200px]">{row.evidence}</td>
                    <td className="py-3 px-4 align-top">
                      <ConfidenceText level={row.confidence} />
                    </td>
                    <td className="py-3 px-4 text-[#9AA5B4] align-top max-w-sm space-y-1.5">
                      {row.rationale && <p>{row.rationale}</p>}
                      {editingNoteId === row.id ? (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="Tu nota de medición o lectura..."
                            className="flex-1 px-2 py-1 text-xs bg-[#0D1014] border border-[#D98A2B] rounded text-[#E8ECF2] focus:outline-none"
                          />
                          <button
                            onClick={() => saveNote(row.id)}
                            className="px-2 py-1 text-[11px] bg-[#D98A2B] text-[#0D1014] rounded font-medium cursor-pointer"
                          >
                            Guardar
                          </button>
                          <button
                            onClick={() => setEditingNoteId(null)}
                            className="px-2 py-1 text-[11px] text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          {notes[row.id] ? (
                            <span className="text-[#34D399] font-mono text-[11px]">Nota: {notes[row.id]}</span>
                          ) : (
                            <span />
                          )}
                          <button
                            onClick={() => {
                              setEditingNoteId(row.id);
                              setDraftNote(notes[row.id] ?? '');
                            }}
                            className="text-[11px] text-[#6D7888] hover:text-[#D98A2B] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {notes[row.id] ? 'Editar nota' : '+ Nota'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* SubTab: Mapa de nodos */}
      {subTab === 'nodos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNodes.map((n) => (
            <article key={n.id} className="border border-[#242C38] bg-[#14181F] rounded-lg p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[#D98A2B]">{n.id}</span>
                    <span className="text-[#6D7888]">·</span>
                    <span className="text-sm font-semibold text-[#E8ECF2]">{n.label}</span>
                  </div>
                  <p className="font-mono text-[11px] text-[#9AA5B4] mt-0.5">
                    Tipo: {n.kind} · Potencial: {n.voltageEstimate}
                  </p>
                </div>
                <ConfidenceText level={n.confidence} />
              </div>
              <p className="text-xs text-[#9AA5B4] leading-relaxed">{n.description}</p>
              {n.crossingNote && (
                <p className="text-xs text-[#FB7185] leading-relaxed">Cruce sin unión: {n.crossingNote}</p>
              )}
              <div className="pt-2 border-t border-[#242C38] text-[11px] font-mono text-[#E8ECF2]/80">
                Terminales: {n.terminals.join(' · ')}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* SubTab: Inventario */}
      {subTab === 'inventario' && (
        <div className="overflow-x-auto border border-[#242C38] rounded-lg bg-[#14181F]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#242C38] text-xs font-mono text-[#9AA5B4]">
                <th className="py-3 px-4 font-medium">ID trabajo</th>
                <th className="py-3 px-4 font-medium">Ref. fábrica</th>
                <th className="py-3 px-4 font-medium">Categoría</th>
                <th className="py-3 px-4 font-medium">Valor / modelo</th>
                <th className="py-3 px-4 font-medium">Confianza</th>
                <th className="py-3 px-4 font-medium">Observaciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242C38] text-xs">
              {filteredInventory.map((c) => (
                <tr key={c.workingId} className="hover:bg-[#1A2029]/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#D98A2B] whitespace-nowrap">{c.workingId}</td>
                  <td className="py-3 px-4 font-mono text-[#E8ECF2] whitespace-nowrap">{c.factoryRef}</td>
                  <td className="py-3 px-4 text-[#9AA5B4] whitespace-nowrap">{c.category}</td>
                  <td className="py-3 px-4 font-mono text-[#E8ECF2]">
                    {c.valueOrModel}
                    {c.toleranceOrTaper && <span className="text-[#9AA5B4]"> · {c.toleranceOrTaper}</span>}
                    {c.polarityNote && <span className="block text-[10px] text-[#FBBF24]">{c.polarityNote}</span>}
                  </td>
                  <td className="py-3 px-4"><ConfidenceText level={c.confidence} /></td>
                  <td className="py-3 px-4 text-[#9AA5B4] max-w-sm">{c.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SubTab: Netlist SPICE */}
      {subTab === 'netlist' && (
        <div className="border border-[#242C38] rounded-lg bg-[#0F1318] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#242C38] bg-[#14181F]">
            <span className="font-mono text-xs text-[#9AA5B4]">kawai_100f_vcf_working.cir · comentarios explícitos de estado</span>
            <div className="flex items-center gap-2">
              <button
                onClick={copyNetlist}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#323D4D] text-[#E8ECF2] hover:border-[#D98A2B] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedNetlist ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedNetlist ? 'Copiada' : 'Copiar'}
              </button>
              <button
                onClick={() => downloadText('kawai_100f_vcf_working.cir', SPICE_NETLIST_TEXT)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#D98A2B] text-[#0D1014] hover:bg-[#EEA449] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar .cir
              </button>
            </div>
          </div>
          <pre className="p-5 font-mono text-xs leading-relaxed text-[#D8E0EB] overflow-x-auto max-h-[540px]">
            {SPICE_NETLIST_TEXT}
          </pre>
        </div>
      )}

      {/* SubTab: Discrepancias */}
      {subTab === 'discrepancias' && (
        <div className="divide-y divide-[#242C38] border border-[#242C38] rounded-lg bg-[#14181F]">
          {filteredDiscrepancies.map((d) => (
            <div key={d.id} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-4 space-y-1">
                <div className="font-mono text-xs text-[#9AA5B4]">
                  {d.id} · Prioridad {d.severity} ·{' '}
                  <span className={d.status === 'Abierta' ? 'text-[#FB7185]' : d.status === 'Excluida del original' ? 'text-[#FBBF24]' : 'text-[#34D399]'}>
                    {d.status}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#E8ECF2]">{d.topic}</h3>
                <p className="text-[11px] text-[#6D7888]">{d.sourcesCompared}</p>
              </div>
              <p className="lg:col-span-4 text-xs text-[#9AA5B4] leading-relaxed">{d.finding}</p>
              <p className="lg:col-span-4 text-xs text-[#E8ECF2]/90 leading-relaxed">
                <span className="font-mono text-[11px] text-[#D98A2B] block mb-1">Verificación requerida</span>
                {d.requiredVerification}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
