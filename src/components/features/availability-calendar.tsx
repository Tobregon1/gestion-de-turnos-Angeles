'use client';

import {
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import {
  buildCalendarMonthCells,
  computeDayAvailability,
  summarizeWeeklySchedule,
  type DayAvailabilityStatus,
  type DayAvailabilitySummary,
} from '@/lib/availability';
import { cn } from '@/lib/cn';
import { formatDateAR, getTodayISO } from '@/lib/formatters';
import type {
  Appointment,
  BlockedDate,
  WeeklyScheduleConfig,
} from '@/types/studio';

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const STATUS_LABELS: Record<DayAvailabilityStatus, string> = {
  available: 'Disponible',
  partial: 'Con disponibilidad',
  full: 'Completo (sin cupos)',
  closed: 'Cerrado',
  blocked: 'Bloqueado / Feriado',
};

interface AvailabilityCalendarProps {
  selectedDate: string;
  showAllDates: boolean;
  onSelectDate: (isoDate: string) => void;
  appointments: Appointment[];
  scopedProfessionals: string[];
  schedule: WeeklyScheduleConfig;
  blockedDates: BlockedDate[];
  onOpenSettings: (tab?: 'hours' | 'blocks') => void;
  scopeDescription: string;
}

function parseYearMonth(isoDate: string): { year: number; month: number } {
  const [y, m] = isoDate.split('-').map(Number);
  if (y && m) {
    return { year: y, month: m - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

export const AvailabilityCalendar = memo(function AvailabilityCalendar({
  selectedDate,
  showAllDates,
  onSelectDate,
  appointments,
  scopedProfessionals,
  schedule,
  blockedDates,
  onOpenSettings,
  scopeDescription,
}: AvailabilityCalendarProps) {
  const today = getTodayISO();
  const initialYM = parseYearMonth(selectedDate || today);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);

  const cells = useMemo(
    () => buildCalendarMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Agrupa los turnos por fecha para cálculo O(1) por día
  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const apt of appointments) {
      const list = map.get(apt.date);
      if (list) {
        list.push(apt);
      } else {
        map.set(apt.date, [apt]);
      }
    }
    return map;
  }, [appointments]);

  const { daySummaries, monthStats } = useMemo(() => {
    const map = new Map<string, DayAvailabilitySummary>();
    let availableDays = 0;
    let partialDays = 0;
    let fullDays = 0;
    let blockedDays = 0;

    for (const cell of cells) {
      const dayApts = appointmentsByDate.get(cell.iso) ?? [];
      const summary = computeDayAvailability(
        cell.iso,
        scopedProfessionals,
        dayApts,
        schedule,
        blockedDates
      );
      map.set(cell.iso, summary);

      if (cell.inCurrentMonth) {
        if (summary.status === 'available') availableDays++;
        else if (summary.status === 'partial') partialDays++;
        else if (summary.status === 'full') fullDays++;
        else if (summary.status === 'blocked') blockedDays++;
      }
    }

    return {
      daySummaries: map,
      monthStats: { availableDays, partialDays, fullDays, blockedDays },
    };
  }, [cells, appointmentsByDate, scopedProfessionals, schedule, blockedDates]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    const { year, month } = parseYearMonth(today);
    setViewYear(year);
    setViewMonth(month);
    onSelectDate(today);
  };

  const scheduleSummaryText = summarizeWeeklySchedule(schedule);

  return (
    <section
      aria-label="Calendario mensual de disponibilidad"
      className="bg-white rounded-3xl border border-beige-100 shadow-soft overflow-hidden"
    >
      {/* Cabecera del calendario */}
      <div className="px-5 py-4 border-b border-beige-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-semibold text-ink-primary leading-tight">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h3>
            <p className="text-[11px] text-ink-secondary mt-0.5 truncate">
              {scopeDescription} • {scheduleSummaryText}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mes anterior"
              className="p-2 rounded-xl text-ink-secondary hover:bg-beige-50 hover:text-ink-primary transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-ink-secondary hover:bg-blush-50 hover:text-blush-400 transition-colors"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Mes siguiente"
              className="p-2 rounded-xl text-ink-secondary hover:bg-beige-50 hover:text-ink-primary transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenSettings('hours')}
              aria-label="Configurar horarios y días libres"
              title="Configurar horarios, feriados y días libres"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-beige-50 hover:bg-blush-50 border border-beige-200 hover:border-blush-200 text-xs font-semibold text-ink-secondary hover:text-blush-400 transition-colors ml-0.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Horarios</span>
            </button>
          </div>
        </div>

        {/* Resumen rápido del mes */}
        <div className="grid grid-cols-4 gap-1.5">
          <div className="px-2 py-2 rounded-2xl bg-emerald-50/70 border border-emerald-200/60 text-center">
            <span className="block font-serif text-base font-semibold text-emerald-700 tabular-nums leading-none">
              {monthStats.availableDays}
            </span>
            <span className="block text-[10px] font-medium text-emerald-700/80 mt-1">
              Libres
            </span>
          </div>
          <div className="px-2 py-2 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-center">
            <span className="block font-serif text-base font-semibold text-amber-800 tabular-nums leading-none">
              {monthStats.partialDays}
            </span>
            <span className="block text-[10px] font-medium text-amber-800/80 mt-1">
              Con cupos
            </span>
          </div>
          <div className="px-2 py-2 rounded-2xl bg-rose-50 border border-rose-200/80 text-center">
            <span className="block font-serif text-base font-semibold text-rose-700 tabular-nums leading-none">
              {monthStats.fullDays}
            </span>
            <span className="block text-[10px] font-medium text-rose-700/80 mt-1">
              Completos
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenSettings('blocks')}
            title="Gestionar feriados y días libres"
            className="px-2 py-2 rounded-2xl bg-slate-100/80 hover:bg-slate-200/70 border border-slate-200/90 text-center transition-colors"
          >
            <span className="block font-serif text-base font-semibold text-slate-700 tabular-nums leading-none">
              {monthStats.blockedDays}
            </span>
            <span className="block text-[10px] font-medium text-slate-600 mt-1">
              Feriados
            </span>
          </button>
        </div>
      </div>

      {/* Grilla mensual */}
      <div className="p-4">
        <div className="grid grid-cols-7 gap-1.5 mb-2">
          {WEEKDAY_HEADERS.map((wd) => (
            <div
              key={wd}
              className="text-center text-[10px] font-semibold uppercase tracking-wider text-ink-muted py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell) => {
            const summary = daySummaries.get(cell.iso);
            const status: DayAvailabilityStatus =
              summary?.status ?? 'available';
            const isSelected = !showAllDates && selectedDate === cell.iso;
            const isToday = cell.iso === today;
            const activeCount = summary?.activeAppointments ?? 0;
            const occupancyPct = summary?.occupancyPct ?? 0;
            const hasPartialBlock =
              status === 'partial' && (summary?.dayBlocks.length ?? 0) > 0;

            const statusClasses =
              status === 'blocked'
                ? 'bg-slate-100/90 border-slate-300/90 text-slate-700 hover:bg-slate-200/70'
                : status === 'full'
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100/80'
                  : status === 'partial'
                    ? 'bg-amber-50/75 border-amber-200/90 text-ink-primary hover:bg-amber-50'
                    : status === 'available'
                      ? 'bg-emerald-50/45 border-emerald-200/60 text-ink-primary hover:bg-emerald-50/90'
                      : 'bg-beige-50/60 border-transparent text-ink-muted hover:bg-beige-100/70';

            const dotClasses =
              status === 'blocked'
                ? 'bg-slate-500'
                : status === 'full'
                  ? 'bg-rose-500'
                  : status === 'partial'
                    ? 'bg-amber-400'
                    : status === 'available'
                      ? 'bg-emerald-400'
                      : 'bg-beige-300';

            const blockSummaryText =
              summary && summary.dayBlocks.length > 0
                ? summary.dayBlocks
                    .map(
                      (b) =>
                        `${b.professional ?? 'Salón'}${b.reason ? `: ${b.reason}` : ''}`
                    )
                    .join(' · ')
                : '';

            const tooltip = `${formatDateAR(cell.iso)} — ${STATUS_LABELS[status]}${
              blockSummaryText ? ` (${blockSummaryText})` : ''
            }${
              activeCount > 0
                ? ` · ${activeCount} ${activeCount === 1 ? 'turno' : 'turnos'} (${occupancyPct}%)`
                : ''
            }`;

            const blockedCellLabel = summary?.salonBlock
              ? 'Feriado'
              : 'Franco';

            return (
              <button
                key={cell.iso}
                type="button"
                title={tooltip}
                aria-label={tooltip}
                aria-pressed={isSelected}
                onClick={() => {
                  if (!cell.inCurrentMonth) {
                    const { year, month } = parseYearMonth(cell.iso);
                    setViewYear(year);
                    setViewMonth(month);
                  }
                  onSelectDate(cell.iso);
                }}
                className={cn(
                  'relative flex flex-col items-center justify-between rounded-2xl border p-1.5 min-h-[54px] transition-all text-center',
                  statusClasses,
                  !cell.inCurrentMonth && 'opacity-40',
                  isSelected &&
                    'ring-2 ring-blush-400 ring-offset-1 border-blush-400 shadow-xs z-10',
                  isToday && !isSelected && 'ring-1 ring-ink-primary/30'
                )}
              >
                <div className="w-full flex items-center justify-between px-0.5">
                  <span
                    className={cn(
                      'text-xs font-semibold tabular-nums leading-none',
                      isToday && 'text-blush-400 font-bold'
                    )}
                  >
                    {cell.day}
                  </span>
                  <span
                    className={cn('w-2 h-2 rounded-full shrink-0', dotClasses)}
                  />
                </div>

                {status === 'blocked' ? (
                  <span className="text-[9px] font-bold uppercase tracking-tight text-slate-600 leading-none truncate max-w-full">
                    {blockedCellLabel}
                  </span>
                ) : status === 'full' ? (
                  <span className="text-[9px] font-bold uppercase tracking-tight text-rose-700 leading-none">
                    Lleno
                  </span>
                ) : status === 'partial' ? (
                  <div className="w-full space-y-1">
                    <span className="block text-[9px] font-semibold text-amber-800 tabular-nums leading-none truncate">
                      {activeCount > 0
                        ? `${activeCount} ${activeCount === 1 ? 'turno' : 'turnos'}`
                        : hasPartialBlock
                          ? 'Parcial'
                          : 'Cupos'}
                    </span>
                    <div className="w-full h-1 bg-amber-200/70 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.max(12, occupancyPct)}%` }}
                        className="h-full bg-amber-500 rounded-full"
                      />
                    </div>
                  </div>
                ) : status === 'available' ? (
                  <span className="text-[9px] font-medium text-emerald-700/80 leading-none">
                    Libre
                  </span>
                ) : (
                  <span className="text-[9px] text-ink-muted leading-none">
                    —
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leyenda */}
      <div className="px-5 py-3.5 bg-beige-50/60 border-t border-beige-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          Libre
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
          Con cupos
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          Completo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
          Feriado/Franco
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-beige-300" />
          Cerrado
        </span>
      </div>
    </section>
  );
});
