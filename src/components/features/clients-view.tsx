'use client';

import {
  MessageCircle,
  Pencil,
  Search,
  Trash2,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { isAppointmentActiveStatus } from '@/lib/availability';
import {
  buildAppointmentWhatsAppUrl,
  buildWhatsAppReminderUrl,
  formatARS,
  formatDateAR,
  getInitials,
  getTodayISO,
} from '@/lib/formatters';
import { canDeleteClient } from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type { Appointment, Service } from '@/types/studio';

export function ClientsView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const clients = useStudioStore((s) => s.clients);
  const appointments = useStudioStore((s) => s.appointments);
  const services = useStudioStore((s) => s.services);
  const openClientModal = useStudioStore((s) => s.openClientModal);
  const deleteClient = useStudioStore((s) => s.deleteClient);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const allowDelete = canDeleteClient(currentUser);

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    for (const srv of services) map.set(srv.id, srv);
    return map;
  }, [services]);

  // Próximo turno activo y conteo de ausencias ("No asistió") por clienta
  const { nextAppointmentByClient, noShowCountByClient } = useMemo(() => {
    const today = getTodayISO();
    const nextMap = new Map<string, Appointment>();
    const noShowMap = new Map<string, number>();

    for (const apt of appointments) {
      if (apt.clientId && apt.status === 'No asistió') {
        noShowMap.set(apt.clientId, (noShowMap.get(apt.clientId) ?? 0) + 1);
      }
    }

    const upcoming = appointments
      .filter(
        (apt) =>
          apt.date >= today &&
          isAppointmentActiveStatus(apt.status) &&
          apt.status !== 'Completado'
      )
      .toSorted((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      );

    for (const apt of upcoming) {
      if (apt.clientId && !nextMap.has(apt.clientId)) {
        nextMap.set(apt.clientId, apt);
      }
    }
    return { nextAppointmentByClient: nextMap, noShowCountByClient: noShowMap };
  }, [appointments]);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (cli) =>
        cli.name.toLowerCase().includes(q) ||
        cli.phone.includes(q) ||
        cli.instagram.toLowerCase().includes(q)
    );
  }, [clients, deferredQuery]);

  const handleDelete = (cliId: string) => {
    openConfirmModal(
      'Eliminar clienta',
      '¿Querés eliminar esta ficha de clienta de forma permanente?',
      () => deleteClient(cliId)
    );
  };

  return (
    <div className="space-y-6 view-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, teléfono o Instagram..."
            className="w-full pl-11 pr-4 py-2.5 rounded-2xl bg-white border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 shadow-xs transition-colors"
          />
        </div>

        <Button onClick={() => openClientModal()}>
          <UserPlus className="w-4 h-4" />
          <span>Nueva Clienta</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 bg-white rounded-3xl p-12 border border-beige-100 text-center space-y-3">
            <p className="text-sm text-ink-secondary">
              {clients.length === 0
                ? 'Todavía no tenés clientas registradas.'
                : 'No se encontraron clientas con ese criterio.'}
            </p>
            {clients.length === 0 ? (
              <Button size="sm" onClick={() => openClientModal()}>
                <UserPlus className="w-4 h-4" />
                <span>Registrar primera clienta</span>
              </Button>
            ) : null}
          </div>
        ) : (
          filtered.map((cli) => {
            const nextApt = nextAppointmentByClient.get(cli.id);
            const noShowCount = noShowCountByClient.get(cli.id) ?? 0;
            const nextService = nextApt
              ? serviceMap.get(nextApt.serviceId)
              : undefined;
            const waUrl = nextApt
              ? buildAppointmentWhatsAppUrl({
                  clientName: cli.name,
                  phone: cli.phone,
                  serviceName: nextService?.name ?? 'tu servicio',
                  professional: nextApt.professional,
                  date: nextApt.date,
                  time: nextApt.time,
                  bookingCode: nextApt.bookingCode,
                  price: nextApt.price,
                  deposit: nextApt.deposit,
                })
              : buildWhatsAppReminderUrl(cli.name, cli.phone);
            const waTitle = nextApt
              ? `Recordar turno del ${formatDateAR(nextApt.date)} a las ${nextApt.time} hs por WhatsApp`
              : 'Enviar WhatsApp';
            const initials = getInitials(cli.name);

            return (
              <div
                key={cli.id}
                className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft hover:border-blush-200 transition-colors space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-blush-50 text-blush-400 font-serif font-semibold text-base flex items-center justify-center border border-blush-100 shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-serif text-lg font-semibold text-ink-primary leading-tight truncate">
                        {cli.name}
                      </h4>
                      <div className="flex items-center gap-3 mt-1 text-xs text-ink-secondary flex-wrap">
                        <span>{cli.phone}</span>
                        {cli.instagram ? (
                          <span className="text-blush-400 font-medium">
                            {cli.instagram}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={waTitle}
                      aria-label={`Enviar WhatsApp a ${cli.name}`}
                      className="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Editar"
                      aria-label={`Editar ${cli.name}`}
                      onClick={() => openClientModal(cli.id)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    {allowDelete ? (
                      <Button
                        variant="danger"
                        size="icon"
                        title="Eliminar"
                        aria-label={`Eliminar ${cli.name}`}
                        onClick={() => handleDelete(cli.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-beige-50/80 border border-beige-100">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Notas Técnicas
                  </p>
                  <p className="text-xs text-ink-primary leading-relaxed">
                    {cli.notes || 'Sin notas técnicas registradas.'}
                  </p>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-xs">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-ink-secondary">
                      Visitas:{' '}
                      <strong className="text-ink-primary tabular-nums">
                        {cli.visits || 0}
                      </strong>
                    </span>
                    {noShowCount > 0 ? (
                      <span
                        title="Turnos marcados como No asistió"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 tabular-nums"
                      >
                        <UserX className="w-3 h-3" />
                        <span>
                          {noShowCount}{' '}
                          {noShowCount === 1 ? 'ausencia' : 'ausencias'}
                        </span>
                      </span>
                    ) : null}
                  </div>
                  <span className="text-ink-secondary">
                    Total gastado:{' '}
                    <strong className="text-ink-primary tabular-nums">
                      {formatARS(cli.totalSpent || 0)}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
