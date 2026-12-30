import { useEffect, useRef, useState } from 'react';
import { X, Save, Pencil, Trash2, Check } from 'lucide-react';
import {
  formatPresetSpec,
  type BankPreset,
  type PresetSource,
} from '../audio/presetBank';

type FilterTab = 'all' | PresetSource;

interface PresetBankModalProps {
  open: boolean;
  focusSave?: boolean;
  onClose: () => void;
  activePresetId: string;
  manualPresets: BankPreset[];
  factoryPresets: BankPreset[];
  userPresets: BankPreset[];
  onLoadPreset: (preset: BankPreset) => void;
  onCreatePreset: (name: string, description: string) => void;
  onOverwriteActive: (id: string) => void;
  onRenamePreset: (id: string, name: string, description: string) => void;
  onDeletePreset: (id: string) => void;
}

export function PresetBankModal({
  open,
  focusSave = false,
  onClose,
  activePresetId,
  manualPresets,
  factoryPresets,
  userPresets,
  onLoadPreset,
  onCreatePreset,
  onOverwriteActive,
  onRenamePreset,
  onDeletePreset,
}: PresetBankModalProps) {
  const [tab, setTab] = useState<FilterTab>('all');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setEditingId(null);
      setConfirmDeleteId(null);
      setFeedback(null);
      return;
    }
    if (focusSave) {
      window.setTimeout(() => nameInputRef.current?.focus(), 30);
    }
  }, [open, focusSave]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const activeUserPreset = userPresets.find((p) => p.id === activePresetId);

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback((cur) => (cur === msg ? null : cur)), 1800);
  };

  const handleSaveNew = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      nameInputRef.current?.focus();
      return;
    }
    onCreatePreset(trimmed, newDesc.trim());
    setNewName('');
    setNewDesc('');
    setTab((cur) => (cur === 'manual' || cur === 'factory' ? 'user' : cur));
    flash(`Guardado "${trimmed}"`);
  };

  const handleOverwrite = () => {
    if (!activeUserPreset) return;
    onOverwriteActive(activeUserPreset.id);
    flash(`Actualizado "${activeUserPreset.name}"`);
  };

  const startRename = (preset: BankPreset) => {
    setConfirmDeleteId(null);
    setEditingId(preset.id);
    setEditName(preset.name);
    setEditDesc(preset.description);
  };

  const commitRename = (id: string) => {
    if (!editName.trim()) return;
    onRenamePreset(id, editName.trim(), editDesc.trim());
    setEditingId(null);
    flash('Renombrado');
  };

  const visiblePresets: BankPreset[] =
    tab === 'manual'
      ? manualPresets
      : tab === 'factory'
      ? factoryPresets
      : tab === 'user'
      ? userPresets
      : [...manualPresets, ...userPresets, ...factoryPresets];

  const tabItems: { id: FilterTab; label: string }[] = [
    { id: 'all', label: `Todos (${manualPresets.length + userPresets.length + factoryPresets.length})` },
    { id: 'manual', label: `Manual 100F (${manualPresets.length})` },
    { id: 'user', label: `Mis presets (${userPresets.length})` },
    { id: 'factory', label: `Fábrica (${factoryPresets.length})` },
  ];

  const sourceLabel = (s: PresetSource) =>
    s === 'manual' ? 'Manual' : s === 'user' ? 'Propio' : 'Fábrica';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Banco de presets"
        className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-md border border-[#323D4D] bg-[#14181F] text-[#E8ECF2] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#242C38] px-4 py-3 shrink-0">
          <div>
            <h2 className="text-[13px] font-semibold tracking-wide text-[#E8ECF2]">
              Banco de presets
            </h2>
            <p className="text-[11px] text-[#9AA5B4] mt-0.5">
              Registraciones originales del manual (p. 20–24) y patches propios guardados en el navegador.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar banco de presets"
            className="p-1 text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save current patch bar */}
        <form
          onSubmit={handleSaveNew}
          className="border-b border-[#242C38] bg-[#0F1319] px-4 py-2.5 flex flex-col sm:flex-row gap-2 shrink-0"
        >
          <input
            ref={nameInputRef}
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre para guardar sonido actual…"
            maxLength={42}
            className="flex-1 min-w-0 h-[30px] rounded border border-[#2B3544] bg-[#090C10] px-2.5 text-[11.5px] text-[#E8ECF2] placeholder:text-[#667385] outline-none focus:border-[#46B2E8]"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Nota (opcional)"
            maxLength={90}
            className="sm:w-44 h-[30px] rounded border border-[#2B3544] bg-[#090C10] px-2.5 text-[11px] text-[#E8ECF2] placeholder:text-[#667385] outline-none focus:border-[#46B2E8]"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-[30px] px-3 rounded border border-[#46B2E8] bg-[#162836] text-[11px] font-medium text-[#E8ECF2] hover:bg-[#1E3649] cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-[#46B2E8]" />
              Guardar
            </button>
            {activeUserPreset && (
              <button
                type="button"
                onClick={handleOverwrite}
                title={`Sobrescribir "${activeUserPreset.name}" con los controles actuales`}
                className="h-[30px] px-2.5 rounded border border-[#323D4D] bg-[#14181F] text-[11px] text-[#9AA5B4] hover:text-[#E8ECF2] hover:border-[#46B2E8] cursor-pointer whitespace-nowrap"
              >
                Sobrescribir
              </button>
            )}
          </div>
        </form>

        {/* Tabs + feedback */}
        <div className="flex items-center justify-between gap-2 border-b border-[#242C38] px-4 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-4">
            {tabItems.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`py-2 text-[11px] whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#46B2E8] text-[#E8ECF2] font-medium'
                      : 'border-transparent text-[#8B97A8] hover:text-[#E8ECF2]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {feedback && (
            <span className="text-[10.5px] font-mono text-[#62D2A2] whitespace-nowrap">
              {feedback}
            </span>
          )}
        </div>

        {/* Preset list */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#1E2530]">
          {visiblePresets.length === 0 ? (
            <div className="px-4 py-10 text-center text-[12px] text-[#8B97A8]">
              Todavía no guardaste presets propios. Escribí un nombre arriba y tocá Guardar.
            </div>
          ) : (
            visiblePresets.map((preset) => {
              const isActive = preset.id === activePresetId;
              const isEditing = editingId === preset.id;
              const isConfirmingDelete = confirmDeleteId === preset.id;
              const metaParts = [sourceLabel(preset.source)];
              if (preset.page) metaParts.push(preset.page);
              if (preset.keyHint) metaParts.push(preset.keyHint);
              if (typeof preset.manualVolume === 'number') {
                metaParts.push(`Vol. manual ${preset.manualVolume}`);
              }

              return (
                <div
                  key={preset.id}
                  className={`px-4 py-2.5 flex items-start justify-between gap-3 transition-colors border-l-2 ${
                    isActive
                      ? 'border-l-[#46B2E8] bg-[#18212C]'
                      : 'border-l-transparent hover:bg-[#171C24]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename(preset.id);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          maxLength={42}
                          className="h-[26px] flex-1 min-w-0 rounded border border-[#46B2E8] bg-[#090C10] px-2 text-[11.5px] text-[#E8ECF2] outline-none"
                        />
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename(preset.id);
                            } else if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingId(null);
                            }
                          }}
                          placeholder="Nota"
                          maxLength={90}
                          className="h-[26px] sm:w-44 rounded border border-[#2B3544] bg-[#090C10] px-2 text-[11px] text-[#E8ECF2] outline-none"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => commitRename(preset.id)}
                            className="h-[26px] px-2 rounded border border-[#46B2E8] bg-[#162836] text-[10.5px] text-[#E8ECF2] cursor-pointer"
                            aria-label="Confirmar cambio de nombre"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-[26px] px-2 rounded border border-[#2B3544] text-[10.5px] text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <span className="text-[12.5px] font-medium text-[#E8ECF2]">
                            {preset.name}
                          </span>
                          <span className="text-[10px] font-mono text-[#7E8C9E]">
                            {metaParts.join(' · ')}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9AA5B4] mt-0.5 leading-snug">
                          {preset.description}
                        </p>
                        <div className="text-[10px] font-mono text-[#69778A] mt-0.5">
                          {formatPresetSpec(preset.params)}
                        </div>
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      {preset.source === 'user' && (
                        <>
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePreset(preset.id);
                                  setConfirmDeleteId(null);
                                  flash('Eliminado');
                                }}
                                className="h-[26px] px-2 rounded border border-[#E06C75] bg-[#361A1E] text-[10.5px] text-[#F5B0B6] cursor-pointer"
                              >
                                Borrar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-[26px] px-1.5 rounded border border-[#2B3544] text-[10.5px] text-[#9AA5B4] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startRename(preset)}
                                title="Renombrar preset"
                                aria-label={`Renombrar ${preset.name}`}
                                className="h-[26px] w-[26px] inline-flex items-center justify-center rounded border border-[#242C38] text-[#8B97A8] hover:text-[#E8ECF2] hover:border-[#46B2E8] cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(preset.id)}
                                title="Borrar preset"
                                aria-label={`Borrar ${preset.name}`}
                                className="h-[26px] w-[26px] inline-flex items-center justify-center rounded border border-[#242C38] text-[#8B97A8] hover:text-[#E06C75] hover:border-[#E06C75] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onLoadPreset(preset)}
                        className={`h-[26px] px-2.5 rounded border text-[10.5px] cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'border-[#46B2E8]/70 bg-[#162836] text-[#9AD7F7]'
                            : 'border-[#2B3544] bg-[#0D1014] text-[#D7DFE9] hover:border-[#46B2E8] hover:text-white'
                        }`}
                      >
                        {isActive ? 'Activo' : 'Cargar'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer note */}
        <div className="border-t border-[#242C38] bg-[#0F1319] px-4 py-2 text-[10px] text-[#7E8C9E] flex items-center justify-between gap-2 shrink-0">
          <span>
            El volumen maestro no cambia con presets del manual/fábrica para evitar saltos bruscos.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9AA5B4] hover:text-[#E8ECF2] cursor-pointer whitespace-nowrap"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
