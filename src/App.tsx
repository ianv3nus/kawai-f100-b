/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useState } from 'react';
import { SynthView } from './components/SynthView';

// The synth is the landing tab; the documentation views load only when opened.
const OverviewView = lazy(() => import('./components/OverviewView').then((m) => ({ default: m.OverviewView })));
const SchematicView = lazy(() => import('./components/SchematicView').then((m) => ({ default: m.SchematicView })));
const NetlistView = lazy(() => import('./components/NetlistView').then((m) => ({ default: m.NetlistView })));
const AnalysisView = lazy(() => import('./components/AnalysisView').then((m) => ({ default: m.AnalysisView })));
const ExportModal = lazy(() => import('./components/ExportModal').then((m) => ({ default: m.ExportModal })));

type TabId = 'resumen' | 'esquema' | 'netlist' | 'calculos' | 'sintetizador';

const NAV_ITEMS: { id: TabId; label: string }[] = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'esquema', label: 'Esquema' },
  { id: 'netlist', label: 'Netlist' },
  { id: 'calculos', label: 'Cálculos' },
  { id: 'sintetizador', label: 'Sintetizador' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('sintetizador');
  const [exportOpen, setExportOpen] = useState(false);

  const isSynth = activeTab === 'sintetizador';

  return (
    <div className={`${isSynth ? 'h-dvh overflow-hidden' : 'min-h-screen'} bg-[#0D1014] text-[#E8ECF2] flex flex-col`}>
      {/* Strict 3-zone top navigation bar */}
      <header className="sticky top-0 z-40 border-b border-[#242C38] bg-[#0D1014] shrink-0">
        <div className={`${isSynth ? 'w-full px-4' : 'max-w-[1320px] mx-auto px-4 sm:px-6'} h-11 flex items-center justify-between gap-8`}>
          <button
            onClick={() => setActiveTab('resumen')}
            className="font-display text-base font-bold tracking-tight text-[#E8ECF2] hover:text-[#D98A2B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hawai 100F
          </button>

          <nav className="hidden md:flex items-center gap-6 text-xs sm:text-sm font-medium" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#D98A2B] text-[#E8ECF2]'
                      : 'border-transparent text-[#9AA5B4] hover:text-[#E8ECF2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            onClick={() => setExportOpen(true)}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#0D1014] hover:bg-[#EEA449] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exportar Netlist
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav className="md:hidden flex items-center gap-4 px-4 pb-2 overflow-x-auto text-xs font-medium border-t border-[#1B222C]" aria-label="Navegación móvil">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`pt-2 pb-0.5 border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'border-[#D98A2B] text-[#E8ECF2]' : 'border-transparent text-[#9AA5B4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main
        className={
          isSynth
            ? 'flex-1 min-h-0 w-full px-2 py-2 flex flex-col'
            : 'flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10'
        }
      >
        <Suspense fallback={null}>
        {activeTab === 'resumen' && <OverviewView onNavigate={(t) => setActiveTab(t)} />}
        {activeTab === 'esquema' && <SchematicView />}
        {activeTab === 'netlist' && <NetlistView />}
        {activeTab === 'calculos' && <AnalysisView />}
        </Suspense>
        {activeTab === 'sintetizador' && <SynthView />}
      </main>

      {!isSynth && (
        <footer className="border-t border-[#242C38] py-6 px-4 sm:px-6 mt-12">
          <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#6D7888]">
            <span>Reconstrucción documental VCF · Hawai 100F / Xeisco S-100F</span>
            <span>Modificaciones Kenton y R=470 Ω aisladas del modelo de fábrica</span>
          </div>
        </footer>
      )}

      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal open onClose={() => setExportOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
