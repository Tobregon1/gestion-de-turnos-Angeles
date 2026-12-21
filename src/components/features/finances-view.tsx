'use client';

import {
  ArrowLeft,
  FileSpreadsheet,
  Plus,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CategoryBadge,
  RoleBadge,
  TransactionCategoryBadge,
} from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import {
  computeProfessionalBilling,
  MANUAL_INCOME_LABEL,
} from '@/lib/billing';
import { BRAND } from '@/lib/brand';
import { formatARS, formatDateAR, getTodayISO } from '@/lib/formatters';
import {
  canAccessTransaction,
  canViewFinances,
  getAllowedRubros,
  getAllowedTransactionCategories,
  getDefaultHomeRoute,
} from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type {
  Appointment,
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '@/types/studio';

const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Transferencia',
  'Tarjeta / Mercado Pago',
];

const FILTER_TYPES: Array<'Todos' | TransactionType> = [
  'Todos',
  'Ingreso',
  'Egreso',
];

type PeriodFilter = 'all' | 'this_month' | 'last_month' | 'today';

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  all: 'Todos los períodos',
  this_month: 'Este mes',
  last_month: 'Mes pasado',
  today: 'Hoy',
};

function getPreviousMonthPrefix(todayISO: string): string {
  const [y, m] = todayISO.split('-').map(Number);
  if (!y || !m) return todayISO.slice(0, 7);
  const prev = new Date(y, m - 2, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
}

export function FinancesView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const allTransactions = useStudioStore((s) => s.transactions);
  const appointments = useStudioStore((s) => s.appointments);
  const staff = useStudioStore((s) => s.staff);
  const openTransactionModal = useStudioStore((s) => s.openTransactionModal);
  const deleteTransaction = useStudioStore((s) => s.deleteTransaction);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;
  const allowedCategories = getAllowedTransactionCategories(currentUser);

  const [filterType, setFilterType] = useState<'Todos' | TransactionType>(
    'Todos'
  );
  const [filterCategory, setFilterCategory] = useState<
    'Todos' | TransactionCategory
  >('Todos');
  const [filterProfessional, setFilterProfessional] = useState<string>('Todos');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');

  const today = getTodayISO();
  const currentMonthPrefix = today.slice(0, 7);
  const previousMonthPrefix = getPreviousMonthPrefix(today);

  const appointmentMap = useMemo(() => {
    const map = new Map<string, Appointment>();
    for (const apt of appointments) map.set(apt.id, apt);
    return map;
  }, [appointments]);

  const staffByNameLower = useMemo(() => {
    return new Map(
      staff.map((m) => [m.displayName.trim().toLowerCase(), m])
    );
  }, [staff]);

  const knownProfessionals = useMemo(() => {
    const names = new Set<string>();
    for (const member of staff) {
      if (member.active && member.role !== 'admin') {
        names.add(member.displayName);
      }
    }
    for (const apt of appointments) {
      if (apt.professional.trim()) names.add(apt.professional.trim());
    }
    return Array.from(names).toSorted((a, b) => a.localeCompare(b));
  }, [staff, appointments]);

  const scopedTransactions = useMemo(() => {
    return allTransactions.filter((tx) => {
      if (!canAccessTransaction(currentUser, tx)) return false;
      if (periodFilter === 'today') return tx.date === today;
      if (periodFilter === 'this_month') {
        return tx.date.startsWith(currentMonthPrefix);
      }
      if (periodFilter === 'last_month') {
        return tx.date.startsWith(previousMonthPrefix);
      }
      return true;
    });
  }, [
    allTransactions,
    currentUser,
    periodFilter,
    today,
    currentMonthPrefix,
    previousMonthPrefix,
  ]);

  // Mapa tx.id -> nombre de profesional (si está vinculado a un turno)
  const professionalByTxId = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of scopedTransactions) {
      if (tx.appointmentId) {
        const apt = appointmentMap.get(tx.appointmentId);
        if (apt?.professional) {
          map.set(tx.id, apt.professional);
        }
      }
    }
    return map;
  }, [scopedTransactions, appointmentMap]);

  const professionalBilling = useMemo(
    () =>
      computeProfessionalBilling(
        scopedTransactions,
        appointmentMap,
        knownProfessionals
      ),
    [scopedTransactions, appointmentMap, knownProfessionals]
  );

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    const byMethod = new Map<PaymentMethod, number>(
      PAYMENT_METHODS.map((m) => [m, 0])
    );

    for (const tx of scopedTransactions) {
      const amount = Number(tx.amount);
      if (tx.type === 'Ingreso') {
        totalIn += amount;
        byMethod.set(tx.method, (byMethod.get(tx.method) ?? 0) + amount);
      } else {
        totalOut += amount;
      }
    }

    const methodTotals = PAYMENT_METHODS.map((method) => {
      const amount = byMethod.get(method) ?? 0;
      const pct = totalIn > 0 ? Math.round((amount / totalIn) * 100) : 0;
      return { name: method, amount, pct };
    });

    return {
      totalIn,
      totalOut,
      balance: totalIn - totalOut,
      methodTotals,
    };
  }, [scopedTransactions]);

  const filteredTransactions = useMemo(() => {
    return scopedTransactions.filter((tx) => {
      const matchType = filterType === 'Todos' || tx.type === filterType;
      const matchCat =
        singleRubro !== null ||
        filterCategory === 'Todos' ||
        tx.category === filterCategory;
      const txProf = professionalByTxId.get(tx.id) ?? null;
      const matchProf =
        filterProfessional === 'Todos' ||
        (filterProfessional === MANUAL_INCOME_LABEL
          ? txProf === null
          : txProf !== null &&
            txProf.trim().toLowerCase() ===
              filterProfessional.trim().toLowerCase());
      return matchType && matchCat && matchProf;
    });
  }, [
    scopedTransactions,
    filterType,
    filterCategory,
    singleRubro,
    filterProfessional,
    professionalByTxId,
  ]);

  const handleExportExcel = async () => {
    if (filteredTransactions.length === 0) {
      toast.info('No hay movimientos para exportar con el filtro actual');
      return;
    }

    const descriptionParts = [
      PERIOD_LABELS[periodFilter],
      filterType === 'Todos' ? 'Ingresos y Egresos' : `${filterType}s`,
      filterCategory === 'Todos' ? 'Todos los rubros' : filterCategory,
      filterProfessional === 'Todos'
        ? 'Todas las profesionales'
        : filterProfessional,
    ];

    const periodTag =
      periodFilter === 'this_month'
        ? currentMonthPrefix
        : periodFilter === 'last_month'
          ? previousMonthPrefix
          : today;

    const typeTag = filterType === 'Todos' ? '' : `_${filterType}s`;
    const profTag =
      filterProfessional === 'Todos'
        ? ''
        : `_${filterProfessional.replace(/\s+/g, '_')}`;
    const filename = `${BRAND.name}_Caja${typeTag}${profTag}_${periodTag}.xlsx`;

    const exportProfBilling = computeProfessionalBilling(
      filteredTransactions,
      appointmentMap,
      filterProfessional === 'Todos' ? knownProfessionals : []
    );

    // Carga el generador OOXML/ZIP bajo demanda solo al exportar
    const { downloadTransactionsExcel } = await import('@/lib/excel-export');
    downloadTransactionsExcel(filteredTransactions, {
      filename,
      filterDescription: descriptionParts.join(' · '),
      professionalByTxId,
      professionalBilling: exportProfBilling,
    });
    toast.success(
      `Planilla Excel descargada (${filteredTransactions.length} ${
        filteredTransactions.length === 1 ? 'movimiento' : 'movimientos'
      })`
    );
  };

  const handleDelete = (txId: string) => {
    openConfirmModal(
      'Eliminar movimiento',
      '¿Seguro que deseás eliminar este registro de la caja?',
      () => deleteTransaction(txId)
    );
  };

  if (!canViewFinances(currentUser)) {
    return (
      <div className="bg-white rounded-3xl p-10 sm:p-12 border border-beige-100 shadow-soft text-center max-w-lg mx-auto space-y-4 view-fade-in">
        <div className="w-14 h-14 rounded-2xl bg-blush-50 text-blush-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="font-serif text-xl font-semibold text-ink-primary">
          Sección exclusiva de Administración
        </h3>
        <p className="text-sm text-ink-secondary">
          Solo las cuentas con rol Admin pueden ver y gestionar Caja y Finanzas.
        </p>
        <div className="pt-2">
          <Link
            href={getDefaultHomeRoute(currentUser)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-blush-300 hover:bg-blush-400 text-white text-sm font-semibold transition-colors shadow-blush"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Agenda y Turnos</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 view-fade-in">
      {singleRubro ? (
        <div className="flex items-center justify-between bg-white rounded-3xl px-5 py-3.5 border border-beige-100 shadow-soft">
          <p className="text-xs font-medium text-ink-secondary">
            Mostrando únicamente movimientos de tu sección asignada
          </p>
          <CategoryBadge category={singleRubro} />
        </div>
      ) : null}

      {/* Resumen Financiero */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            {singleRubro ? `Ingresos • ${singleRubro}` : 'Ingresos Totales'}
          </p>
          <p className="font-serif text-3xl font-semibold text-emerald-700 mt-2 tabular-nums">
            {formatARS(summary.totalIn)}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            {singleRubro ? `Egresos • ${singleRubro}` : 'Egresos Totales'}
          </p>
          <p className="font-serif text-3xl font-semibold text-rose-600 mt-2 tabular-nums">
            {formatARS(summary.totalOut)}
          </p>
        </div>

        <div className="bg-gradient-to-br from-blush-50 to-white rounded-3xl p-6 border border-blush-200/70 shadow-soft">
          <p className="text-xs font-semibold uppercase tracking-wider text-blush-400">
            {singleRubro ? `Balance • ${singleRubro}` : 'Balance Neto'}
          </p>
          <p className="font-serif text-3xl font-semibold text-ink-primary mt-2 tabular-nums">
            {formatARS(summary.balance)}
          </p>
        </div>
      </div>

      {/* Desglose por método de pago */}
      <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft">
        <h3 className="font-serif text-lg font-semibold text-ink-primary mb-4">
          Ingresos por Método de Pago
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {summary.methodTotals.map((m) => (
            <div
              key={m.name}
              className="p-4 rounded-2xl bg-beige-50/70 border border-beige-100 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink-primary">{m.name}</span>
                <span className="text-blush-400 font-bold tabular-nums">
                  {m.pct}%
                </span>
              </div>
              <p className="font-serif text-xl font-semibold text-ink-primary tabular-nums">
                {formatARS(m.amount)}
              </p>
              <div className="w-full h-2 bg-beige-100 rounded-full overflow-hidden">
                <div
                  style={{ width: `${m.pct}%` }}
                  className="h-full bg-blush-300 rounded-full transition-[width] duration-500 ease-out"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Facturación por Profesional (ideal para cierres y comisiones) */}
      {professionalBilling.length > 0 ? (
        <div className="bg-white rounded-3xl p-6 border border-beige-100 shadow-soft space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Facturación por Profesional
              </h3>
              <p className="text-xs text-ink-secondary">
                {PERIOD_LABELS[periodFilter]} • Tocá una tarjeta para filtrar
                sus movimientos
              </p>
            </div>
            {filterProfessional !== 'Todos' ? (
              <button
                type="button"
                onClick={() => setFilterProfessional('Todos')}
                className="text-xs font-semibold text-blush-400 hover:underline self-start sm:self-auto"
              >
                Ver todas las profesionales
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {professionalBilling.map((item) => {
              const staffInfo = staffByNameLower.get(
                item.professional.trim().toLowerCase()
              );
              const isSelected = filterProfessional === item.professional;
              return (
                <button
                  key={item.professional}
                  type="button"
                  onClick={() =>
                    setFilterProfessional(
                      isSelected ? 'Todos' : item.professional
                    )
                  }
                  className={`p-4 rounded-2xl border text-left transition-all space-y-3 ${
                    isSelected
                      ? 'bg-blush-50/50 border-blush-300 ring-2 ring-blush-200/70'
                      : 'bg-beige-50/60 border-beige-100 hover:border-blush-200 hover:bg-beige-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <UserCheck className="w-3.5 h-3.5 text-blush-400 shrink-0" />
                        <span className="font-semibold text-sm text-ink-primary truncate">
                          {item.professional}
                        </span>
                      </div>
                      {staffInfo ? (
                        <div className="mt-1">
                          <RoleBadge role={staffInfo.role} />
                        </div>
                      ) : null}
                    </div>
                    <span className="text-xs font-bold text-blush-400 tabular-nums shrink-0">
                      {item.pct}%
                    </span>
                  </div>

                  <div>
                    <p className="font-serif text-2xl font-semibold text-emerald-700 tabular-nums leading-tight">
                      {formatARS(item.income)}
                    </p>
                    <p className="text-[11px] text-ink-secondary mt-1 tabular-nums">
                      {item.appointmentsCount}{' '}
                      {item.isManualBucket
                        ? item.appointmentsCount === 1
                          ? 'movimiento'
                          : 'movimientos'
                        : item.appointmentsCount === 1
                          ? 'turno cobrado'
                          : 'turnos cobrados'}
                      {item.averageTicket > 0
                        ? ` · Ticket prom. ${formatARS(item.averageTicket)}`
                        : ''}
                    </p>
                  </div>

                  <div className="w-full h-1.5 bg-beige-200/70 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${item.pct}%` }}
                      className="h-full bg-blush-300 rounded-full transition-[width] duration-500 ease-out"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Historial de Movimientos */}
      <div className="bg-white rounded-3xl border border-beige-100 shadow-soft overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-beige-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex bg-beige-50 p-1 rounded-2xl border border-beige-100 self-start">
              {FILTER_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    filterType === type
                      ? 'bg-white text-ink-primary shadow-xs'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {type === 'Todos' ? 'Todos' : `${type}s`}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrar por período"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
              className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
            >
              <option value="all">Período: Todos</option>
              <option value="this_month">Este mes</option>
              <option value="last_month">Mes pasado</option>
              <option value="today">Hoy</option>
            </select>

            {!singleRubro && allowedCategories.length > 1 ? (
              <select
                aria-label="Filtrar por rubro o categoría"
                value={filterCategory}
                onChange={(e) =>
                  setFilterCategory(
                    e.target.value as 'Todos' | TransactionCategory
                  )
                }
                className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
              >
                <option value="Todos">Rubro: Todos</option>
                {allowedCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            ) : null}

            {knownProfessionals.length > 0 ? (
              <select
                aria-label="Filtrar por profesional"
                value={filterProfessional}
                onChange={(e) => setFilterProfessional(e.target.value)}
                className="px-3.5 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-xs font-medium text-ink-primary focus:outline-none focus:border-blush-300"
              >
                <option value="Todos">Profesional: Todas</option>
                {knownProfessionals.map((prof) => (
                  <option key={prof} value={prof}>
                    {prof}
                  </option>
                ))}
                <option value={MANUAL_INCOME_LABEL}>
                  {MANUAL_INCOME_LABEL}
                </option>
              </select>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleExportExcel()}
              className="rounded-2xl px-4 py-2.5 border-emerald-200/90 text-emerald-700 hover:bg-emerald-50/70"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Exportar Excel</span>
            </Button>

            <Button
              size="sm"
              onClick={openTransactionModal}
              className="rounded-2xl px-5 py-2.5"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Movimiento</span>
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-beige-50/60 text-[11px] uppercase tracking-wider text-ink-muted border-b border-beige-100">
                <th className="py-3.5 px-6 font-semibold">Fecha</th>
                <th className="py-3.5 px-6 font-semibold">Concepto</th>
                <th className="py-3.5 px-6 font-semibold">Rubro</th>
                <th className="py-3.5 px-6 font-semibold">Profesional</th>
                <th className="py-3.5 px-6 font-semibold">Método</th>
                <th className="py-3.5 px-6 font-semibold text-right">Monto</th>
                <th className="py-3.5 px-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-beige-100/80 text-sm">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-ink-secondary"
                  >
                    No hay movimientos registrados.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const prof = professionalByTxId.get(tx.id);
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-beige-50/40 transition-colors"
                    >
                      <td className="py-4 px-6 text-xs text-ink-secondary whitespace-nowrap tabular-nums">
                        {formatDateAR(tx.date)}
                      </td>
                      <td className="py-4 px-6 font-medium text-ink-primary">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              tx.type === 'Ingreso'
                                ? 'bg-emerald-400'
                                : 'bg-rose-400'
                            }`}
                          />
                          <span>{tx.concept}</span>
                        </div>
                      </td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        <TransactionCategoryBadge category={tx.category} />
                      </td>
                      <td className="py-4 px-6 text-xs text-ink-secondary whitespace-nowrap">
                        {prof ?? <span className="text-ink-muted">—</span>}
                      </td>
                      <td className="py-4 px-6 text-xs text-ink-secondary whitespace-nowrap">
                        {tx.method}
                      </td>
                      <td
                        className={`py-4 px-6 text-right font-semibold whitespace-nowrap tabular-nums ${
                          tx.type === 'Ingreso'
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {tx.type === 'Ingreso' ? '+' : '-'}{' '}
                        {formatARS(tx.amount)}
                      </td>
                      <td className="py-4 px-4 text-right">
                        <Button
                          variant="danger"
                          size="icon"
                          title="Eliminar"
                          aria-label={`Eliminar movimiento ${tx.concept}`}
                          onClick={() => handleDelete(tx.id)}
                          className="p-1.5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
