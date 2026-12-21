'use client';

import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarOff,
  Check,
  Heart,
  MessageCircle,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import {
  WeeklyIncomeChart,
  type DailyIncomePoint,
} from '@/components/features/weekly-income-chart';
import {
  CategoryBadge,
  DepositBadge,
  StatusBadge,
  WebBookingBadge,
} from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { isAppointmentActiveStatus } from '@/lib/availability';
import {
  buildAppointmentReminderMessage,
  buildAppointmentWhatsAppUrl,
  formatARS,
  getOffsetDateISO,
  getTodayISO,
} from '@/lib/formatters';
import {
  canAccessAppointment,
  canAccessService,
  canAccessTransaction,
  canViewDashboard,
  getAllowedRubros,
  getUserSectionLabel,
} from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type { Client, Service } from '@/types/studio';

const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function DashboardView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const allAppointments = useStudioStore((s) => s.appointments);
  const allTransactions = useStudioStore((s) => s.transactions);
  const clients = useStudioStore((s) => s.clients);
  const allServices = useStudioStore((s) => s.services);
  const staff = useStudioStore((s) => s.staff);
  const openAppointmentModal = useStudioStore((s) => s.openAppointmentModal);
  const openCheckoutModal = useStudioStore((s) => s.openCheckoutModal);

  const today = getTodayISO();
  const currentMonthPrefix = today.slice(0, 7);
  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;
  const sectionLabel = getUserSectionLabel(currentUser);

  const clientMap = useMemo(() => {
    const map = new Map<string, Client>();
    for (const cli of clients) map.set(cli.id, cli);
    return map;
  }, [clients]);

  const serviceMap = useMemo(() => {
    const map = new Map<string, Service>();
    for (const srv of allServices) map.set(srv.id, srv);
    return map;
  }, [allServices]);

  const staffByName = useMemo(() => {
    return new Map(staff.map((m) => [m.displayName, m]));
  }, [staff]);

  const services = useMemo(
    () => allServices.filter((s) => canAccessService(currentUser, s)),
    [allServices, currentUser]
  );

  const appointments = useMemo(
    () =>
      allAppointments.filter((apt) =>
        canAccessAppointment(currentUser, apt, serviceMap, staffByName)
      ),
    [allAppointments, currentUser, serviceMap, staffByName]
  );

  const transactions = useMemo(
    () => allTransactions.filter((tx) => canAccessTransaction(currentUser, tx)),
    [allTransactions, currentUser]
  );

  const metrics = useMemo(() => {
    const todayAppointments = appointments
      .filter((apt) => apt.date === today)
      .toSorted((a, b) => a.time.localeCompare(b.time));

    const completedTodayCount = todayAppointments.filter(
      (apt) => apt.status === 'Completado'
    ).length;

    const completedTotalCount = appointments.filter(
      (apt) => apt.status === 'Completado'
    ).length;

    let todayIncome = 0;
    let monthIncome = 0;
    let totalIncome = 0;
    let incomeCount = 0;
    let manicuraIncome = 0;
    let peluqueriaIncome = 0;
    const incomeByDate = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.type !== 'Ingreso') continue;
      const amt = Number(tx.amount);
      totalIncome += amt;
      incomeCount++;
      if (tx.date === today) todayIncome += amt;
      if (tx.date.startsWith(currentMonthPrefix)) monthIncome += amt;
      if (tx.category === 'Manicura') manicuraIncome += amt;
      if (tx.category === 'Peluquería') peluqueriaIncome += amt;
      incomeByDate.set(tx.date, (incomeByDate.get(tx.date) ?? 0) + amt);
    }

    const last7Days: DailyIncomePoint[] = [];
    for (let i = 6; i >= 0; i--) {
      const iso = getOffsetDateISO(-i);
      const [y, m, d] = iso.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      last7Days.push({
        label: DAY_NAMES[dateObj.getDay()],
        iso,
        amount: incomeByDate.get(iso) ?? 0,
        isToday: iso === today,
      });
    }

    const totalCatIncome = manicuraIncome + peluqueriaIncome;
    const manicuraPct =
      totalCatIncome > 0
        ? Math.round((manicuraIncome / totalCatIncome) * 100)
        : 50;
    const peluqueriaPct = totalCatIncome > 0 ? 100 - manicuraPct : 50;
    const averageTicket =
      incomeCount > 0 ? Math.round(totalIncome / incomeCount) : 0;

    return {
      todayAppointments,
      completedTodayCount,
      completedTotalCount,
      todayIncome,
      monthIncome,
      totalIncome,
      averageTicket,
      manicuraIncome,
      peluqueriaIncome,
      manicuraPct,
      peluqueriaPct,
      last7Days,
    };
  }, [appointments, transactions, today, currentMonthPrefix]);

  if (!canViewDashboard(currentUser)) {
    return null;
  }

  return (
    <div className="space-y-6 view-fade-in">
      {/* Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
              Turnos de Hoy
            </p>
            <p className="font-serif text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
              {metrics.todayAppointments.length}
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {metrics.completedTodayCount} completados • {sectionLabel}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blush-50 text-blush-400 flex items-center justify-center shrink-0">
            <CalendarCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
              Ingresos de Hoy
            </p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
              {formatARS(metrics.todayIncome)}
            </p>
            <p className="text-xs text-emerald-600 mt-1">
              {singleRubro ? `Caja ${singleRubro}` : 'Caja diaria activa'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-beige-50 text-blush-400 flex items-center justify-center border border-beige-100 shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
              Ingresos del Mes
            </p>
            <p className="font-serif text-2xl sm:text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
              {formatARS(metrics.monthIncome)}
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {singleRubro
                ? `Acumulado ${singleRubro}`
                : 'Acumulado mensual'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blush-50 text-blush-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
              Total Clientas
            </p>
            <p className="font-serif text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
              {clients.length}
            </p>
            <p className="text-xs text-ink-muted mt-1">Base activa CRM</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-beige-50 text-blush-400 flex items-center justify-center border border-beige-100 shrink-0">
            <Heart className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Grid Principal: Próximos Turnos + Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl border border-beige-100 shadow-soft overflow-hidden flex flex-col">
          <div className="px-6 py-5 border-b border-beige-100 flex items-center justify-between">
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                {singleRubro
                  ? `Turnos de Hoy — ${singleRubro}`
                  : 'Turnos de Hoy'}
              </h3>
              <p className="text-xs text-ink-secondary">
                Agenda ordenada por horario
              </p>
            </div>
            <Link
              href="/agenda"
              className="text-xs font-semibold text-blush-400 hover:underline flex items-center gap-1"
            >
              Ver agenda completa <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-beige-100/80 flex-1">
            {metrics.todayAppointments.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-beige-50 text-ink-muted flex items-center justify-center mx-auto">
                  <CalendarOff className="w-6 h-6" />
                </div>
                <p className="text-sm text-ink-secondary">
                  {singleRubro
                    ? `No hay turnos de ${singleRubro} agendados para hoy.`
                    : 'No hay turnos agendados para hoy.'}
                </p>
                <button
                  type="button"
                  onClick={() => openAppointmentModal(null, today)}
                  className="px-4 py-2 rounded-xl bg-blush-50 text-blush-400 text-xs font-semibold hover:bg-blush-100 transition-colors"
                >
                  + Agendar primer turno
                </button>
              </div>
            ) : (
              metrics.todayAppointments.map((apt) => {
                const client = clientMap.get(apt.clientId);
                const service = serviceMap.get(apt.serviceId);

                return (
                  <div
                    key={apt.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-beige-50/40 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-4">
                      <div className="px-3 py-2 rounded-2xl bg-beige-50 border border-beige-100 text-center min-w-[68px]">
                        <span className="block text-sm font-bold text-ink-primary tabular-nums">
                          {apt.time}
                        </span>
                        <span className="block text-[10px] text-ink-muted">
                          {apt.duration} min
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-ink-primary">
                            {client?.name ?? 'Clienta eliminada'}
                          </p>
                          <CategoryBadge
                            category={
                              service?.category ?? singleRubro ?? 'Manicura'
                            }
                          />
                          <DepositBadge
                            deposit={apt.deposit}
                            price={apt.price}
                            status={apt.status}
                          />
                          {apt.source === 'web' ? (
                            <WebBookingBadge bookingCode={apt.bookingCode} />
                          ) : null}
                        </div>
                        <p className="text-xs text-ink-secondary mt-0.5">
                          {service?.name ?? 'Servicio eliminado'} •{' '}
                          <span className="text-ink-muted">
                            {apt.professional}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5">
                      <StatusBadge status={apt.status} />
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
                          title={`Recordatorio WhatsApp:\n${buildAppointmentReminderMessage({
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
                          className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 transition-colors"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      ) : null}
                      {isAppointmentActiveStatus(apt.status) &&
                      apt.status !== 'Completado' ? (
                        <Button
                          size="sm"
                          onClick={() => openCheckoutModal(apt.id)}
                          className="shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {(apt.deposit ?? 0) > 0 ? 'Saldo' : 'Cobrar'}
                          </span>
                        </Button>
                      ) : (
                        <span className="text-xs font-semibold text-ink-secondary tabular-nums">
                          {formatARS(apt.price)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Columna derecha: Ingresos Semanales + Rubro(s) */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-serif text-lg font-semibold text-ink-primary">
                  Ingresos Semanales
                </h3>
                <p className="text-xs text-ink-secondary">
                  {singleRubro
                    ? `Últimos 7 días • ${singleRubro}`
                    : 'Últimos 7 días'}
                </p>
              </div>
              <BarChart3 className="w-5 h-5 text-blush-300" />
            </div>
            <WeeklyIncomeChart data={metrics.last7Days} />
          </div>

          {singleRubro ? (
            <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold text-ink-primary">
                  Tu Sección
                </h3>
                <CategoryBadge category={singleRubro} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-beige-50/80 border border-beige-100">
                  <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">
                    Servicios
                  </p>
                  <p className="font-serif text-xl font-semibold text-ink-primary mt-1 tabular-nums">
                    {services.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-beige-50/80 border border-beige-100">
                  <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">
                    Completados
                  </p>
                  <p className="font-serif text-xl font-semibold text-ink-primary mt-1 tabular-nums">
                    {metrics.completedTotalCount}
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-blush-50/50 border border-blush-100 flex items-center justify-between">
                <span className="text-xs font-medium text-ink-secondary">
                  Ticket promedio
                </span>
                <span className="font-serif text-base font-semibold text-ink-primary tabular-nums">
                  {formatARS(metrics.averageTicket)}
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft space-y-4">
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Distribución por Rubro
              </h3>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-medium mb-1.5">
                    <span className="text-ink-primary">Manicura</span>
                    <span className="text-blush-400 font-semibold tabular-nums">
                      {metrics.manicuraPct}% (
                      {formatARS(metrics.manicuraIncome)})
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-beige-50 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${metrics.manicuraPct}%` }}
                      className="h-full bg-blush-300 rounded-full transition-[width] duration-500 ease-out"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium mb-1.5">
                    <span className="text-ink-primary">Peluquería</span>
                    <span className="text-ink-secondary font-semibold tabular-nums">
                      {metrics.peluqueriaPct}% (
                      {formatARS(metrics.peluqueriaIncome)})
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-beige-50 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${metrics.peluqueriaPct}%` }}
                      className="h-full bg-beige-200 rounded-full transition-[width] duration-500 ease-out"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
