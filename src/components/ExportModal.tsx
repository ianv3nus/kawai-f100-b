import { useState } from 'react';
import { X, Download, Copy, Check } from 'lucide-react';
import {
  SPICE_NETLIST_TEXT,
  generateMarkdownReport,
  generateTerminalMatrixCsv,
} from '../data/kawai100fData';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

function triggerDownload(filename: string, content: string, mime: string) {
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

export function ExportModal({ open, onClose }: ExportModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const handleCopy = async (key: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const items = [
    {
      key: 'cir',
      title: 'Netlist de trabajo (SPICE)',
      filename: 'kawai_100f_vcf_working.cir',
      desc: 'Incluye rieles, valores confirmados, comentarios explícitos de nodos ilegibles y exclusión de mods.',
      content: SPICE_NETLIST_TEXT,
      mime: 'text/plain;charset=utf-8',
    },
    {
      key: 'csv',
      title: 'Matriz de terminales (CSV)',
      filename: 'kawai_100f_matriz_terminales.csv',
      desc: 'Todas las filas de terminales, nodo asignado, subsistema, evidencia, confianza y fundamento.',
      content: generateTerminalMatrixCsv(),
      mime: 'text/csv;charset=utf-8',
    },
    {
      key: 'md',
      title: 'Informe integrado (Markdown)',
      filename: 'kawai_100f_informe_vcf.md',
      desc: 'Resumen ejecutivo A–E, cálculo cuantitativo, discrepancias abiertas y netlist completa.',
      content: generateMarkdownReport(),
      mime: 'text/markdown;charset=utf-8',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar reconstrucción Hawai 100F"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl border border-[#323D4D] bg-[#14181F] rounded-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#242C38]">
          <div>
            <h2 className="text-base font-semibold text-[#E8ECF2]">Exportar reconstrucción VCF</h2>
            <p className="text-xs text-[#9AA5B4] mt-0.5">Hawai 100F / Xeisco S-100F · archivos locales sin dependencias externas</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded text-[#9AA5B4] hover:text-[#E8ECF2] hover:bg-[#1E2530] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="divide-y divide-[#242C38]">
          {items.map((item) => (
            <div key={item.key} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-[#E8ECF2]">{item.title}</h3>
                <p className="text-xs text-[#9AA5B4]">{item.desc}</p>
                <p className="font-mono text-[11px] text-[#6D7888]">{item.filename}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleCopy(item.key, item.content)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#323D4D] rounded text-[#E8ECF2] hover:border-[#D98A2B] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === item.key ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === item.key ? 'Copiado' : 'Copiar'}
                </button>
                <button
                  onClick={() => triggerDownload(item.filename, item.content, item.mime)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#D98A2B] text-[#0D1014] hover:bg-[#EEA449] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
