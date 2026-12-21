'use client';

import {
  Building2,
  CalendarOff,
  Clock,
  CopyCheck,
  Info,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  cloneWeeklySchedule,
  DEFAULT_WEEKLY_SCHEDULE,
  WEEKDAY_KEYS,
  WEEKDAY_LABELS,
} from '@/lib/availability';
import { cn } from '@/lib/cn';
import { formatDateAR, getTodayISO } from '@/lib/formatters';
import {
  canEditSalonSchedule,
  canManageBlockedDate,
  isAdmin,
} from '@/lib/permissions';
import { blockedDateInputSchema, weeklyScheduleSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { WeekdayKey, WeeklyScheduleConfig } from '@/types/studio';

const QUICK_REASONS = ['Feriado', 'Franco', 'Vacaciones', 'Capacitación'];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-xs sm:text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';

interface ScheduleSettingsModalProps {
  open: boolean;
  initialTab: 'hours' | 'blocks';
  defaultDate?: string;
  onClose: () => void;
}

function ScheduleSettingsBody({
  initialTab,
  defaultDate,
  onClose,
}: {
  initialTab: 'hours' | 'blocks';
  defaultDate?: string;
  onClose: () => void;
}) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const staff = useStudioStore((s) => s.staff);
  const schedule = useStudioStore((s) => s.schedule);
  const blockedDates = useStudioStore((s) => s.blockedDates);
  const saveSchedule = useStudioStore((s) => s.saveSchedule);
  const createBlockedDate = useStudioStore((s) => s.createBlockedDate);
  const deleteBlockedDate = useStudioStore((s) => s.deleteBlockedDate);

  const userIsAdmin = isAdmin(currentUser);
  const canEditHours = canEditSalonSchedule(currentUser);

  const [activeTab, setActiveTab] = useState<'hours' | 'blocks'>(initialTab);
  const [draft, setDraft] = useState<WeeklyScheduleConfig>(() =>
    cloneWeeklySchedule(schedule)
  );
  const [hoursError, setHoursError] = useState<string | null>(null);
  const [savingHours, setSavingHours] = useState(false);

  // Formulario de bloqueo de fecha
  const activeProfessionals = staff
    .filter((m) => m.active && m.role !== 'admin')
    .map((m) => m.displayName);

  const [blockDate, setBlockDate] = useState(defaultDate || getTodayISO());
  const [blockScope, setBlockScope] = useState<string>(
    userIsAdmin ? '' : currentUser?.displayName ?? ''
  );
  const [blockReason, setBlockReason] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [savingBlock, setSavingBlock] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const today = getTodayISO();
  const upcomingBlocks = blockedDates
    .filter((b) => b.date >= today)
    .toSorted((a, b) => a.date.localeCompare(b.date));
  const pastBlocks = blockedDates
    .filter((b) => b.date < today)
    .toSorted((a, b) => b.date.localeCompare(a.date));

  const updateDay = (
    key: WeekdayKey,
    patch: Partial<WeeklyScheduleConfig['days'][WeekdayKey]>
  ) => {
    setHoursError(null);
    setDraft((prev) => ({
      ...prev,
      days: {
        ...prev.days,
        [key]: { ...prev.days[key], ...patch },
      },
    }));
  };

  const handleCopyMondayToWeekdays = () => {
    setHoursError(null);
    setDraft((prev) => {
      const mon = prev.days['1'];
      return {
        ...prev,
        days: {
          ...prev.days,
          '2': { ...mon },
          '3': { ...mon },
          '4': { ...mon },
          '5': { ...mon },
        },
      };
    });
  };

  const handleSaveSchedule = async (event: FormEvent) => {
    event.preventDefault();
    if (!canEditHours) return;
    setHoursError(null);

    const parsed = weeklyScheduleSchema.safeParse(draft);
    if (!parsed.success) {
      setHoursError(
        parsed.error.issues[0]?.message ?? 'Revisá los horarios ingresados'
      );
      return;
    }

    setSavingHours(true);
    try {
      const ok = await saveSchedule(parsed.data);
      if (ok) {
        onClose();
      }
    } finally {
      setSavingHours(false);
    }
  };

  const handleCreateBlock = async (event: FormEvent) => {
    event.preventDefault();
    setBlockError(null);

    const parsed = blockedDateInputSchema.safeParse({
      date: blockDate,
      professional: userIsAdmin
        ? blockScope || null
        : currentUser?.displayName ?? null,
      reason: blockReason,
    });

    if (!parsed.success) {
      setBlockError(
        parsed.error.issues[0]?.message ?? 'Revisá la fecha y el motivo'
      );
      return;
    }

    setSavingBlock(true);
    try {
      const ok = await createBlockedDate(parsed.data);
      if (ok) {
        setBlockReason('');
      }
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDeleteBlock = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteBlockedDate(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-5 sm:px-6 sm:py-5 space-y-4">
      {/* Pestañas */}
      <div className="inline-flex w-full bg-beige-50 p-1 rounded-2xl border border-beige-200/80">
        <button
          type="button"
          onClick={() => setActiveTab('hours')}
          className={cn(
            'flex-1 px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5',
            activeTab === 'hours'
              ? 'bg-white text-ink-primary shadow-xs'
              : 'text-ink-secondary hover:text-ink-primary'
          )}
        >
          <Clock className="w-3.5 h-3.5 text-blush-400" />
          <span>Horarios semanales</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('blocks')}
          className={cn(
            'flex-1 px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5',
            activeTab === 'blocks'
              ? 'bg-white text-ink-primary shadow-xs'
              : 'text-ink-secondary hover:text-ink-primary'
          )}
        >
          <CalendarOff className="w-3.5 h-3.5 text-blush-400" />
          <span>Feriados y días libres</span>
          {upcomingBlocks.length > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full bg-blush-50 text-blush-400 text-[10px] font-bold tabular-nums">
              {upcomingBlocks.length}
            </span>
          ) : null}
        </button>
      </div>

      {activeTab === 'hours' ? (
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-blush-50/40 border border-blush-100 text-xs text-ink-secondary flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blush-400 shrink-0 mt-0.5" />
            <p>
              {canEditHours ? (
                <>
                  Estos horarios se guardan en la base de datos y se sincronizan
                  automáticamente con la agenda interna y el portal público{' '}
                  <strong className="text-ink-primary">/reservar</strong>.
                </>
              ) : (
                <>
                  Los horarios generales del salón los configura{' '}
                  <strong className="text-ink-primary">Admin</strong>. Si
                  necesitás marcar un día libre o franco propio, hacelo desde la
                  pestaña{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('blocks')}
                    className="font-semibold text-blush-400 underline"
                  >
                    Feriados y días libres
                  </button>
                  .
                </>
              )}
            </p>
          </div>

          {hoursError ? (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {hoursError}
            </div>
          ) : null}

          {canEditHours ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCopyMondayToWeekdays}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-beige-50 hover:bg-beige-100 border border-beige-200 text-[11px] font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
              >
                <CopyCheck className="w-3.5 h-3.5 text-blush-400" />
                <span>Copiar Lunes a Lun–Vie</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHoursError(null);
                  setDraft(cloneWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-ink-primary transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restaurar por defecto</span>
              </button>
            </div>
          ) : null}

          {/* Grilla de los 7 días */}
          <div className="space-y-1.5">
            {WEEKDAY_KEYS.map((key) => {
              const day = draft.days[key];
              const label = WEEKDAY_LABELS[key];
              return (
                <div
                  key={key}
                  className={cn(
                    'flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 rounded-2xl border transition-colors',
                    day.enabled
                      ? 'bg-white border-beige-200/80'
                      : 'bg-beige-50/70 border-beige-100 opacity-75'
                  )}
                >
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-w-[116px]">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      disabled={!canEditHours}
                      onChange={(e) =>
                        updateDay(key, { enabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-blush-400 cursor-pointer disabled:cursor-not-allowed"
                    />
                    <span className="text-sm font-semibold text-ink-primary">
                      {label.full}
                    </span>
                  </label>

                  {day.enabled ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        aria-label={`Apertura ${label.full}`}
                        disabled={!canEditHours}
                        value={day.start}
                        onChange={(e) =>
                          updateDay(key, { start: e.target.value })
                        }
                        className="px-3 py-1.5 rounded-xl bg-beige-50 border border-beige-200 text-xs font-semibold text-ink-primary tabular-nums focus:outline-none focus:border-blush-300 disabled:opacity-60"
                      />
                      <span className="text-xs text-ink-muted font-medium">
                        a
                      </span>
                      <input
                        type="time"
                        aria-label={`Cierre ${label.full}`}
                        disabled={!canEditHours}
                        value={day.end}
                        onChange={(e) =>
                          updateDay(key, { end: e.target.value })
                        }
                        className="px-3 py-1.5 rounded-xl bg-beige-50 border border-beige-200 text-xs font-semibold text-ink-primary tabular-nums focus:outline-none focus:border-blush-300 disabled:opacity-60"
                      />
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-ink-muted uppercase tracking-wider px-3 py-1 rounded-xl bg-beige-100/80 self-start sm:self-auto">
                      Cerrado
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Duración mínima de hueco */}
          <div className="p-3.5 rounded-2xl bg-beige-50/70 border border-beige-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label
                htmlFor="schedule-min-slot"
                className="block text-xs font-semibold text-ink-primary"
              >
                Hueco mínimo para disponibilidad en calendario
              </label>
              <p className="text-[11px] text-ink-muted">
                Marca un día como &ldquo;Completo&rdquo; cuando no quedan
                espacios libres de al menos esta duración.
              </p>
            </div>
            <select
              id="schedule-min-slot"
              disabled={!canEditHours}
              value={draft.minSlotMinutes}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  minSlotMinutes: Number(e.target.value),
                }))
              }
              className="px-3 py-2 rounded-xl bg-white border border-beige-200 text-xs font-semibold text-ink-primary focus:outline-none focus:border-blush-300 disabled:opacity-60 shrink-0"
            >
              <option value={30}>30 min</option>
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
              <option value={90}>90 min</option>
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={savingHours}>
              {canEditHours ? 'Cancelar' : 'Cerrar'}
            </Button>
            {canEditHours ? (
              <Button type="submit" disabled={savingHours} className="px-6">
                {savingHours ? 'Guardando...' : 'Guardar horarios'}
              </Button>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          {/* Formulario para agregar feriado / día libre */}
          <form
            onSubmit={handleCreateBlock}
            className="p-4 rounded-2xl bg-beige-50/80 border border-beige-200/80 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                {userIsAdmin
                  ? 'Agregar feriado o día libre'
                  : `Bloquear mi día libre (${currentUser?.displayName})`}
              </h4>
            </div>

            {blockError ? (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {blockError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="block-date-input"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1"
                >
                  Fecha *
                </label>
                <input
                  id="block-date-input"
                  type="date"
                  required
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="block-scope-select"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1"
                >
                  Alcance
                </label>
                {userIsAdmin ? (
                  <select
                    id="block-scope-select"
                    value={blockScope}
                    onChange={(e) => setBlockScope(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">Todo el salón (feriado / cerrado)</option>
                    {activeProfessionals.map((prof) => (
                      <option key={prof} value={prof}>
                        Solo {prof} (franco / día libre)
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-beige-200 text-xs font-semibold text-ink-primary flex items-center gap-2">
                    <UserCheck className="w-3.5 h-3.5 text-blush-400" />
                    <span>Solo {currentUser?.displayName}</span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="block-reason-input"
                className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1"
              >
                Motivo (opcional)
              </label>
              <input
                id="block-reason-input"
                type="text"
                maxLength={120}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Ej: Feriado nacional, Franco, Vacaciones..."
                className={INPUT_CLASS}
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_REASONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBlockReason(chip)}
                    className={cn(
                      'px-2.5 py-1 rounded-xl text-[11px] font-medium border transition-colors',
                      blockReason === chip
                        ? 'bg-blush-50 border-blush-300 text-blush-400'
                        : 'bg-white border-beige-200 text-ink-secondary hover:border-blush-200'
                    )}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" size="sm" disabled={savingBlock}>
                <Plus className="w-4 h-4" />
                <span>
                  {savingBlock ? 'Bloqueando...' : 'Bloquear esta fecha'}
                </span>
              </Button>
            </div>
          </form>

          {/* Listado de fechas bloqueadas */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Próximos feriados y días libres ({upcomingBlocks.length})
            </h4>

            {upcomingBlocks.length === 0 ? (
              <div className="p-6 rounded-2xl bg-beige-50/50 border border-beige-100 text-center text-xs text-ink-muted">
                No hay días bloqueados ni feriados cargados a futuro.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {upcomingBlocks.map((block) => {
                  const canDelete = canManageBlockedDate(currentUser, block);
                  return (
                    <div
                      key={block.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white border border-beige-200/80"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold tabular-nums shrink-0">
                          {formatDateAR(block.date)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {block.professional ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-primary">
                                <UserCheck className="w-3.5 h-3.5 text-blush-400" />
                                {block.professional}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                                Todo el salón
                              </span>
                            )}
                            {block.reason ? (
                              <span className="text-xs text-ink-secondary truncate">
                                • {block.reason}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {canDelete ? (
                        <Button
                          variant="danger"
                          size="icon"
                          aria-label="Eliminar bloqueo"
                          title="Desbloquear fecha"
                          disabled={deletingId === block.id}
                          onClick={() => void handleDeleteBlock(block.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            {pastBlocks.length > 0 ? (
              <details className="pt-1">
                <summary className="text-[11px] font-semibold text-ink-muted cursor-pointer hover:text-ink-primary select-none">
                  Ver fechas pasadas ({pastBlocks.length})
                </summary>
                <div className="space-y-1.5 mt-2 max-h-36 overflow-y-auto pr-1">
                  {pastBlocks.map((block) => {
                    const canDelete = canManageBlockedDate(currentUser, block);
                    return (
                      <div
                        key={block.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-beige-50/70 border border-beige-100 text-xs text-ink-muted"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold tabular-nums">
                            {formatDateAR(block.date)}
                          </span>
                          <span>
                            {block.professional ?? 'Todo el salón'}
                            {block.reason ? ` • ${block.reason}` : ''}
                          </span>
                        </div>
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteBlock(block.id)}
                            disabled={deletingId === block.id}
                            className="text-rose-500 hover:text-rose-700 p-1"
                            title="Eliminar registro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </details>
            ) : null}
          </div>

          <div className="pt-1 flex justify-end">
            <Button variant="ghost" onClick={onClose}>
              Listo
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ScheduleSettingsModal({
  open,
  initialTab,
  defaultDate,
  onClose,
}: ScheduleSettingsModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Horarios y Días Libres"
      subtitle="Configurá la jornada semanal, feriados y francos"
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <ScheduleSettingsBody
          key={`${initialTab}-${defaultDate ?? ''}`}
          initialTab={initialTab}
          defaultDate={defaultDate}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}
