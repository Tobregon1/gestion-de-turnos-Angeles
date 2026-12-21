'use client';

import {
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarOff,
  CalendarSearch,
  CalendarX2,
  CheckCircle,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useMemo, useState } from 'react';
import { AvailabilityCalendar } from '@/components/features/availability-calendar';
import {
  CategoryBadge,
  DepositBadge,
  StatusBadge,
  WebBookingBadge,
} from '@/components/ui/badges';

const ScheduleSettingsModal = dynamic(
  () =>
    import('@/components/modals/schedule-modal').then(
      (m) => m.ScheduleSettingsModal
    ),
  { ssr: false }
);
import { Button } from '@/components/ui/button';
import {
  computeDayAvailability,
  formatDurationCompact,
  isAppointmentActiveStatus,
} from '@/lib/availability';
import { cn } from '@/lib/cn';
import {
  buildAppointmentReminderMessage,
  buildAppointmentWhatsAppUrl,
  formatARS,
  formatDateAR,
  formatFullDateAR,
  getTodayISO,
} from '@/lib/formatters';
import {
  canAccessAppointment,
  canManageBlockedDate,
  getAllowedRubros,
  getRoleRubros,
} from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type {
  AppointmentStatus,
  Client,
  Service,
  ServiceCategory,
} from '@/types/studio';

function formatSelectedDateTitle(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return formatDateAR(isoDate);
  return formatFullDateAR(new Date(y, m - 1, d));
}

export function AgendaView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const appointments = useStudioStore((s) => s.appointments);
  const clients = useStudioStore((s) => s.clients);
  const services = useStudioStore((s) => s.services);
  const staff = useStudioStore((s) => s.staff);
  const schedule = useStudioStore((s) => s.schedule);
  const blockedDates = useStudioStore((s) => s.blockedDates);
  const openAppointmentModal = useStudioStore((s) => s.openAppointmentModal);
  const openCheckoutModal = useStudioStore((s) => s.openCheckoutModal);
  const changeAppointmentStatus = useStudioStore(
    (s) => s.changeAppointmentStatus
  );
  const deleteAppointment = useStudioStore((s) => s.deleteAppointment);
  const deleteBlockedDate = useStudioStore((s) => s.deleteBlockedDate);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const [filterDate, setFilterDate] = useState(getTodayISO);
  const [showAllDates, setShowAllDates] = useState(false);
  const [filterCategory, setFilterCategory] = useState<
    'Todos' | ServiceCategory
  >('Todos');
  const [filterProfessional, setFilterProfessional] = useState<string>('Todos');
  const [filterStatus, setFilterStatus] = useState<'Todos' | AppointmentStatus>(
    'Todos'
  );
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'hours' | 'blocks';
  }>({ open: false, tab: 'hours' });

  const handleSelectCalendarDate = useCallback((iso: string) => {
    setFilterDate(iso);
    setShowAllDates(false);
  }, []);

  const handleOpenSettings = useCallback((tab: 'hours' | 'blocks' = 'hours') => {
    setSettingsModal({ open: true, tab });
  }, []);

  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;

  const clientMap = useMemo(() => {
    const map = new Map<string, Client>();
    for (const cli of clients) map.set(cli.id, cli);
    return map;
  }, [clients]);

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    for (const srv of services) map.set(srv.id, srv);
    return map;
  }, [services]);

  const staffByName = useMemo(() => {
    return new Map(staff.map((m) => [m.displayName, m]));
  }, [staff]);

  // Profesionales activos dentro del rubro seleccionado
  const availableProfessionals = useMemo(() => {
    const userRubros = getAllowedRubros(currentUser);
    const activeCategory =
      userRubros.length === 1 ? userRubros[0] : filterCategory;

    const activeSpecialists = staff.filter((member) => {
      if (!member.active || member.role === 'admin') return false;
      const memberRubros = getRoleRubros(member.role);
      if (activeCategory === 'Todos') {
        return memberRubros.some((r) => userRubros.includes(r));
      }
      return memberRubros.includes(activeCategory);
    });

    if (activeSpecialists.length > 0) {
      return activeSpecialists.map((m) => m.displayName);
    }

    const activeAdmins = staff
      .filter((member) => member.active && member.role === 'admin')
      .map((m) => m.displayName);
    return activeAdmins;
  }, [currentUser, staff, filterCategory]);

  const effectiveProfessional = availableProfessionals.includes(
    filterProfessional
  )
    ? filterProfessional
    : 'Todos';

  const scopedProfessionals = useMemo(() => {
    if (effectiveProfessional !== 'Todos') {
      return [effectiveProfessional];
    }
    return availableProfessionals;
  }, [effectiveProfessional, availableProfessionals]);

  // Turnos visibles para el calendario (filtrados por usuario, rubro y profesional, sin filtrar fecha ni estado)
  const calendarAppointments = useMemo(() => {
    const userRubros = getAllowedRubros(currentUser);
    const activeCategory =
      userRubros.length === 1 ? userRubros[0] : filterCategory;

    return appointments.filter((apt) => {
      if (!canAccessAppointment(currentUser, apt, serviceMap, staffByName)) {
        return false;
      }
      const srv = serviceMap.get(apt.serviceId);
      const matchCat =
        activeCategory === 'Todos' || srv?.category === activeCategory;
      const matchProf =
        effectiveProfessional === 'Todos' ||
        apt.professional.trim().toLowerCase() ===
          effectiveProfessional.trim().toLowerCase();
      return matchCat && matchProf;
    });
  }, [
    appointments,
    currentUser,
    serviceMap,
    staffByName,
    filterCategory,
    effectiveProfessional,
  ]);

  // Disponibilidad detallada del día seleccionado
  const selectedDaySummary = useMemo(() => {
    const dayApts = calendarAppointments.filter(
      (apt) => apt.date === filterDate
    );
    return computeDayAvailability(
      filterDate,
      scopedProfessionals,
      dayApts,
      schedule,
      blockedDates
    );
  }, [
    calendarAppointments,
    filterDate,
    scopedProfessionals,
    schedule,
    blockedDates,
  ]);

  // Lista final de turnos (aplica además fecha y estado)
  const filtered = useMemo(() => {
    return calendarAppointments
      .filter((apt) => {
        const matchDate = showAllDates || apt.date === filterDate;
        const matchStatus =
          filterStatus === 'Todos' || apt.status === filterStatus;
        return matchDate && matchStatus;
      })
      .toSorted((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      );
  }, [calendarAppointments, showAllDates, filterDate, filterStatus]);

  const scopeDescription = (() => {
    if (effectiveProfessional !== 'Todos') return effectiveProfessional;
    if (singleRubro) return `Sección ${singleRubro}`;
    if (filterCategory !== 'Todos') return `Rubro ${filterCategory}`;
    return 'Todo el salón';
  })();

  const handleDelete = (aptId: string) => {
    openConfirmModal(
      'Eliminar turno',
      'Esta acción eliminará el turno de la agenda de forma permanente.',
      () => deleteAppointment(aptId)
    );
  };

  return (
    <div className="space-y-6 view-fade-in">
      {/* Barra de filtros */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-beige-100 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-beige-50 px-3 py-2 rounded-2xl border border-beige-200">
            <Calendar className="w-4 h-4 text-blush-400" />
            <input
              type="date"
              aria-label="Filtrar por fecha"
              value={filterDate}
              onChange={(e) => {
                setFilterDate(e.target.value);
                setShowAllDates(false);
              }}
              className="bg-transparent text-sm font-medium text-ink-primary focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAllDates((prev) => !prev)}
            className={`px-3.5 py-2 rounded-2xl text-xs font-semibold border transition-colors ${
              showAllDates
                ? 'bg-blush-50 border-blush-300 text-blush-400'
                : 'bg-white border-beige-200 text-ink-secondary hover:bg-beige-50'
            }`}
          >
            {showAllDates
              ? 'Mostrando todas las fechas'
              : 'Ver todas las fechas'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {singleRubro ? (
            <div className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 flex items-center gap-2">
              <span className="text-xs font-medium text-ink-secondary">
                Sección:
              </span>
              <CategoryBadge category={singleRubro} />
            </div>
          ) : (
            <select
              aria-label="Filtrar por rubro"
              value={filterCategory}
              onChange={(e) => {
                setFilterCategory(e.target.value as 'Todos' | ServiceCategory);
                setFilterProfessional('Todos');
              }}
              className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
            >
              <option value="Todos">Rubro: Todos</option>
              {allowedRubros.map((rubro) => (
                <option key={rubro} value={rubro}>
                  {rubro}
                </option>
              ))}
            </select>
          )}

          {availableProfessionals.length > 1 ? (
            <select
              aria-label="Filtrar por profesional"
              value={effectiveProfessional}
              onChange={(e) => setFilterProfessional(e.target.value)}
              className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
            >
              <option value="Todos">Profesional: Todas</option>
              {availableProfessionals.map((prof) => (
                <option key={prof} value={prof}>
                  {prof}
                </option>
              ))}
            </select>
          ) : null}

          <select
            aria-label="Filtrar por estado"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'Todos' | AppointmentStatus)
            }
            className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
          >
            <option value="Todos">Estado: Todos</option>
            <option value="Confirmado">Confirmado</option>
            <option value="En Atención">En Atención</option>
            <option value="Completado">Completado</option>
            <option value="Cancelado">Cancelado</option>
            <option value="No asistió">No asistió</option>
          </select>

          <Button
            size="sm"
            onClick={() =>
              openAppointmentModal(
                null,
                filterDate,
                undefined,
                effectiveProfessional !== 'Todos'
                  ? effectiveProfessional
                  : undefined
              )
            }
            className="rounded-2xl px-4 py-2"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Turno</span>
          </Button>
        </div>
      </div>

      {/* Layout principal: Calendario de disponibilidad + Panel del día y turnos */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 xl:sticky xl:top-24">
          <AvailabilityCalendar
            selectedDate={filterDate}
            showAllDates={showAllDates}
            onSelectDate={handleSelectCalendarDate}
            appointments={calendarAppointments}
            scopedProfessionals={scopedProfessionals}
            schedule={schedule}
            blockedDates={blockedDates}
            onOpenSettings={handleOpenSettings}
            scopeDescription={scopeDescription}
          />
        </div>

        <div className="xl:col-span-7 space-y-4 min-w-0">
          {/* Resumen de disponibilidad del día seleccionado */}
          {!showAllDates ? (
            <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Disponibilidad del día
                    </p>
                    <span className="text-[11px] font-medium text-ink-secondary tabular-nums">
                      •{' '}
                      {selectedDaySummary.daySchedule.enabled
                        ? `${selectedDaySummary.daySchedule.start}–${selectedDaySummary.daySchedule.end} hs`
                        : 'Cerrado habitualmente'}
                    </span>
                  </div>
                  <h3 className="font-serif text-lg font-semibold text-ink-primary capitalize mt-0.5">
                    {formatSelectedDateTitle(filterDate)}
                  </h3>
                </div>

                <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border',
                      selectedDaySummary.status === 'blocked'
                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                        : selectedDaySummary.status === 'full'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : selectedDaySummary.status === 'partial'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : selectedDaySummary.status === 'available'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-beige-100 text-ink-muted border-beige-200'
                    )}
                  >
                    {selectedDaySummary.status === 'blocked' ? (
                      <>
                        <CalendarOff className="w-3.5 h-3.5" />
                        <span>
                          {selectedDaySummary.salonBlock
                            ? selectedDaySummary.salonBlock.reason ||
                              'Feriado / Cerrado'
                            : 'Día libre / bloqueado'}
                        </span>
                      </>
                    ) : selectedDaySummary.status === 'full' ? (
                      <>
                        <CalendarX2 className="w-3.5 h-3.5" />
                        <span>Completo — sin cupos</span>
                      </>
                    ) : selectedDaySummary.status === 'partial' ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          Con disponibilidad ({selectedDaySummary.occupancyPct}%
                          ocupado)
                        </span>
                      </>
                    ) : selectedDaySummary.status === 'available' ? (
                      <>
                        <CalendarCheck2 className="w-3.5 h-3.5" />
                        <span>Día disponible</span>
                      </>
                    ) : (
                      <span>Día no laboral</span>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setSettingsModal({ open: true, tab: 'blocks' })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-beige-50 hover:bg-slate-100 border border-beige-200 hover:border-slate-300 text-[11px] font-semibold text-ink-secondary hover:text-slate-700 transition-colors"
                    title="Bloquear este día o cargar un feriado/franco"
                  >
                    <CalendarOff className="w-3 h-3" />
                    <span>Bloquear día</span>
                  </button>
                </div>
              </div>

              {/* Bloqueos activos para esta fecha */}
              {selectedDaySummary.dayBlocks.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                  {selectedDaySummary.dayBlocks.map((block) => {
                    const canRemove = canManageBlockedDate(currentUser, block);
                    return (
                      <span
                        key={block.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700"
                      >
                        {block.professional ? (
                          <UserCheck className="w-3.5 h-3.5 text-blush-400" />
                        ) : (
                          <Building2 className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span className="font-semibold">
                          {block.professional ?? 'Todo el salón'}
                        </span>
                        {block.reason ? (
                          <span className="text-slate-500">
                            · {block.reason}
                          </span>
                        ) : null}
                        {canRemove ? (
                          <button
                            type="button"
                            onClick={() => void deleteBlockedDate(block.id)}
                            title="Quitar bloqueo"
                            aria-label="Quitar bloqueo"
                            className="ml-0.5 p-0.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        ) : null}
                      </span>
                    );
                  })}
                  {selectedDaySummary.activeAppointments > 0 ? (
                    <span className="text-[11px] text-amber-700 font-medium ml-auto">
                      Hay {selectedDaySummary.activeAppointments}{' '}
                      {selectedDaySummary.activeAppointments === 1
                        ? 'turno previo'
                        : 'turnos previos'}{' '}
                      en esta fecha
                    </span>
                  ) : null}
                </div>
              ) : null}

              {selectedDaySummary.byProfessional.length > 0 &&
              selectedDaySummary.status !== 'closed' ? (
                <div className="space-y-3 pt-1">
                  {selectedDaySummary.byProfessional.map((prof) => (
                    <div
                      key={prof.professional}
                      className={cn(
                        'p-3.5 rounded-2xl border space-y-2.5',
                        prof.isBlocked
                          ? 'bg-slate-50/80 border-slate-200/80'
                          : 'bg-beige-50/70 border-beige-100'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'w-2 h-2 rounded-full shrink-0',
                              prof.isBlocked
                                ? 'bg-slate-400'
                                : prof.isFull
                                  ? 'bg-rose-500'
                                  : prof.activeAppointments > 0
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                            )}
                          />
                          <span className="text-xs font-semibold text-ink-primary">
                            {prof.professional}
                          </span>
                          <span className="text-[11px] text-ink-muted tabular-nums">
                            • {prof.activeAppointments}{' '}
                            {prof.activeAppointments === 1
                              ? 'turno'
                              : 'turnos'}
                          </span>
                        </div>

                        <span
                          className={cn(
                            'text-[11px] font-semibold tabular-nums',
                            prof.isBlocked
                              ? 'text-slate-600'
                              : prof.isFull
                                ? 'text-rose-700'
                                : prof.activeAppointments > 0
                                  ? 'text-amber-800'
                                  : 'text-emerald-700'
                          )}
                        >
                          {prof.isBlocked
                            ? prof.blockReason || 'No atiende'
                            : prof.isFull
                              ? 'Agenda completa (100%)'
                              : `${prof.occupancyPct}% ocupado`}
                        </span>
                      </div>

                      {prof.isBlocked ? (
                        <p className="text-[11px] text-slate-600">
                          Bloqueado para reservas online en{' '}
                          <strong className="font-semibold">/reservar</strong>.
                        </p>
                      ) : (
                        <>
                          <div className="w-full h-1.5 bg-beige-200/70 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${prof.occupancyPct}%` }}
                              className={cn(
                                'h-full rounded-full transition-[width] duration-300',
                                prof.isFull
                                  ? 'bg-rose-500'
                                  : prof.activeAppointments > 0
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                              )}
                            />
                          </div>

                          {prof.isFull ? (
                            <p className="text-[11px] text-rose-700 font-medium">
                              Todos los horarios ocupados para este día.
                            </p>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-ink-muted mr-1">
                                Horarios libres:
                              </span>
                              {prof.freeWindows.map((win) => (
                                <button
                                  key={`${prof.professional}-${win.start}-${win.end}`}
                                  type="button"
                                  onClick={() =>
                                    openAppointmentModal(
                                      null,
                                      filterDate,
                                      win.start,
                                      prof.professional
                                    )
                                  }
                                  title={`Agendar con ${prof.professional} a las ${win.start} (${formatDurationCompact(win.minutes)} disponibles)`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-blush-50 border border-beige-200 hover:border-blush-300 text-[11px] font-semibold text-ink-primary hover:text-blush-400 transition-colors tabular-nums"
                                >
                                  <Plus className="w-3 h-3 text-blush-400" />
                                  <span>
                                    {win.start}–{win.end}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : selectedDaySummary.status === 'closed' ? (
                <p className="text-xs text-ink-secondary">
                  Este día está configurado como cerrado en el horario semanal
                  del salón. Igual podés agendar un turno especial o habilitarlo
                  desde <strong>Horarios</strong>.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Lista de turnos */}
          <div className="space-y-3">
            {filtered.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 border border-beige-100 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-beige-50 text-ink-muted flex items-center justify-center mx-auto">
                  <CalendarSearch className="w-7 h-7" />
                </div>
                <h4 className="font-serif text-lg font-semibold text-ink-primary">
                  {showAllDates
                    ? 'No se encontraron turnos'
                    : 'Sin turnos agendados para este día'}
                </h4>
                <p className="text-sm text-ink-secondary">
                  {showAllDates
                    ? 'Probá cambiando los filtros seleccionados.'
                    : selectedDaySummary.isBlockedDay
                      ? 'Este día está bloqueado para reservas online.'
                      : 'Podés elegir un horario libre arriba o agendar un nuevo turno.'}
                </p>
                {!showAllDates && !selectedDaySummary.isBlockedDay ? (
                  <div className="pt-1">
                    <Button
                      size="sm"
                      onClick={() =>
                        openAppointmentModal(
                          null,
                          filterDate,
                          selectedDaySummary.daySchedule.start,
                          effectiveProfessional !== 'Todos'
                            ? effectiveProfessional
                            : undefined
                        )
                      }
                    >
                      <Plus className="w-4 h-4" />
                      <span>Agendar turno este día</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              filtered.map((apt) => {
                const client = clientMap.get(apt.clientId);
                const service = serviceMap.get(apt.serviceId);

                return (
                  <div
                    key={apt.id}
                    className="list-item-virtual bg-white rounded-3xl p-5 border border-beige-100 shadow-soft hover:border-blush-200 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4">
                      <div className="px-3.5 py-2.5 rounded-2xl bg-beige-50 border border-beige-100 text-center min-w-[82px]">
                        <span className="block text-[10px] font-semibold text-ink-muted uppercase tabular-nums">
                          {formatDateAR(apt.date)}
                        </span>
                        <span className="block text-base font-bold text-ink-primary mt-0.5 tabular-nums">
                          {apt.time}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-ink-primary">
                            {client?.name ?? 'Clienta eliminada'}
                          </h4>
                          <CategoryBadge
                            category={
                              service?.category ?? singleRubro ?? 'Manicura'
                            }
                          />
                          <StatusBadge status={apt.status} />
                          <DepositBadge
                            deposit={apt.deposit}
                            price={apt.price}
                            status={apt.status}
                          />
                          {apt.source === 'web' ? (
                            <WebBookingBadge bookingCode={apt.bookingCode} />
                          ) : null}
                        </div>
                        <p className="text-sm text-ink-secondary">
                          {service?.name ?? 'Servicio eliminado'} •{' '}
                          <span className="font-semibold text-ink-primary tabular-nums">
                            {formatARS(apt.price)}
                          </span>{' '}
                          <span className="text-xs text-ink-muted">
                            ({apt.duration} min)
                          </span>
                        </p>
                        <p className="text-xs text-ink-muted flex items-center gap-1.5 flex-wrap">
                          <UserCheck className="w-3.5 h-3.5 text-blush-300 shrink-0" />
                          <span>{apt.professional}</span>
                          {apt.notes ? (
                            <span className="italic">
                              • &ldquo;{apt.notes}&rdquo;
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center flex-wrap gap-2 md:justify-end border-t md:border-t-0 pt-3 md:pt-0 border-beige-100">
                      {isAppointmentActiveStatus(apt.status) &&
                      apt.status !== 'Completado' &&
                      client?.phone ? (
                        <a
                          href={buildAppointmentWhatsAppUrl({
                            clientName: client.name,
                            phone: client.phone,
                            serviceName: service?.name ?? 'tu servicio',
                            professional: apt.professional,
                            date: apt.date,
                            time: apt.time,
                            bookingCode: apt.bookingCode,
                            price: apt.price,
                            deposit: apt.deposit,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Enviar recordatorio por WhatsApp:\n${buildAppointmentReminderMessage({
                            clientName: client.name,
                            serviceName: service?.name ?? 'tu servicio',
                            professional: apt.professional,
                            date: apt.date,
                            time: apt.time,
                            bookingCode: apt.bookingCode,
                            price: apt.price,
                            deposit: apt.deposit,
                          })}`}
                          aria-label={`Enviar recordatorio por WhatsApp a ${client.name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-semibold transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Recordar</span>
                        </a>
                      ) : null}

                      {isAppointmentActiveStatus(apt.status) &&
                      apt.status !== 'Completado' ? (
                        <Button
                          size="sm"
                          onClick={() => openCheckoutModal(apt.id)}
                          className="shadow-xs"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>
                            {(apt.deposit ?? 0) > 0
                              ? 'Cobrar saldo'
                              : 'Completar y Cobrar'}
                          </span>
                        </Button>
                      ) : null}

                      <select
                        aria-label="Cambiar estado del turno"
                        value={apt.status}
                        onChange={(e) =>
                          void changeAppointmentStatus(
                            apt.id,
                            e.target.value as AppointmentStatus
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
                      >
                        <option value="Confirmado">Confirmado</option>
                        <option value="En Atención">En Atención</option>
                        <option value="Completado">Completado</option>
                        <option value="Cancelado">Cancelado</option>
                        <option value="No asistió">No asistió</option>
                      </select>

                      <Button
                        variant="ghost"
                        size="icon"
                        title="Editar"
                        aria-label="Editar turno"
                        onClick={() => openAppointmentModal(apt.id)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>

                      <Button
                        variant="danger"
                        size="icon"
                        title="Eliminar"
                        aria-label="Eliminar turno"
                        onClick={() => handleDelete(apt.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {settingsModal.open ? (
        <ScheduleSettingsModal
          open={settingsModal.open}
          initialTab={settingsModal.tab}
          defaultDate={filterDate}
          onClose={() => setSettingsModal((prev) => ({ ...prev, open: false }))}
        />
      ) : null}
    </div>
  );
}
