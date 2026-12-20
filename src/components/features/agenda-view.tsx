'use client';

import {
  Calendar,
  CalendarSearch,
  CheckCircle,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryBadge, StatusBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { formatARS, formatDateAR, getTodayISO } from '@/lib/formatters';
import {
  canAccessAppointment,
  getAllowedRubros,
} from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type {
  AppointmentStatus,
  Client,
  Service,
  ServiceCategory,
} from '@/types/studio';

export function AgendaView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const appointments = useStudioStore((s) => s.appointments);
  const clients = useStudioStore((s) => s.clients);
  const services = useStudioStore((s) => s.services);
  const staff = useStudioStore((s) => s.staff);
  const openAppointmentModal = useStudioStore((s) => s.openAppointmentModal);
  const openCheckoutModal = useStudioStore((s) => s.openCheckoutModal);
  const changeAppointmentStatus = useStudioStore(
    (s) => s.changeAppointmentStatus
  );
  const deleteAppointment = useStudioStore((s) => s.deleteAppointment);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;

  const [filterDate, setFilterDate] = useState(getTodayISO);
  const [showAllDates, setShowAllDates] = useState(false);
  const [filterCategory, setFilterCategory] = useState<
    'Todos' | ServiceCategory
  >('Todos');
  const [filterStatus, setFilterStatus] = useState<'Todos' | AppointmentStatus>(
    'Todos'
  );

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

  const filtered = useMemo(() => {
    const userRubros = getAllowedRubros(currentUser);
    const activeCategory =
      userRubros.length === 1 ? userRubros[0] : filterCategory;
    return appointments
      .filter((apt) => {
        if (!canAccessAppointment(currentUser, apt, serviceMap, staffByName)) {
          return false;
        }
        const srv = serviceMap.get(apt.serviceId);
        const matchDate = showAllDates || apt.date === filterDate;
        const matchCat =
          activeCategory === 'Todos' || srv?.category === activeCategory;
        const matchStatus =
          filterStatus === 'Todos' || apt.status === filterStatus;
        return matchDate && matchCat && matchStatus;
      })
      .toSorted((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      );
  }, [
    appointments,
    currentUser,
    serviceMap,
    staffByName,
    showAllDates,
    filterDate,
    filterCategory,
    filterStatus,
  ]);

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
              onChange={(e) =>
                setFilterCategory(e.target.value as 'Todos' | ServiceCategory)
              }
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
          </select>

          <Button
            size="sm"
            onClick={() => openAppointmentModal(null, filterDate)}
            className="rounded-2xl px-4 py-2"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Turno</span>
          </Button>
        </div>
      </div>

      {/* Lista de turnos */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 border border-beige-100 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-beige-50 text-ink-muted flex items-center justify-center mx-auto">
              <CalendarSearch className="w-7 h-7" />
            </div>
            <h4 className="font-serif text-lg font-semibold text-ink-primary">
              No se encontraron turnos
            </h4>
            <p className="text-sm text-ink-secondary">
              Probá cambiando la fecha o los filtros seleccionados.
            </p>
          </div>
        ) : (
          filtered.map((apt) => {
            const client = clientMap.get(apt.clientId);
            const service = serviceMap.get(apt.serviceId);

            return (
              <div
                key={apt.id}
                className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft hover:border-blush-200 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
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
                  {apt.status !== 'Completado' && apt.status !== 'Cancelado' ? (
                    <Button
                      size="sm"
                      onClick={() => openCheckoutModal(apt.id)}
                      className="shadow-xs"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Completar y Cobrar</span>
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
  );
}
