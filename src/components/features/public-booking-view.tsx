'use client';

import {
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  RefreshCw,
  Scissors,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { CategoryBadge, StatusBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import {
  buildCalendarMonthCells,
  computePublicDayStatus,
  DEFAULT_WORKING_HOURS,
  generateBookableStartTimes,
} from '@/lib/availability';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import {
  formatARS,
  formatDateAR,
  formatFullDateAR,
  getTodayISO,
} from '@/lib/formatters';
import { getRoleRubros } from '@/lib/permissions';
import { getPublicBookingClient } from '@/lib/public-booking-client';
import {
  publicBookingCreateSchema,
  publicBookingLookupSchema,
} from '@/lib/validators';
import type {
  PublicBookingCatalog,
  PublicBookingRecord,
  ServiceCategory,
  StorageMode,
} from '@/types/studio';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTHS = [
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

const INPUT_CLASS =
  'w-full px-4 py-3 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return formatDateAR(iso);
  return formatFullDateAR(new Date(y, m - 1, d));
}

function getNowInfo(): { todayISO: string; nowMinutes: number } {
  const d = new Date();
  return {
    todayISO: getTodayISO(),
    nowMinutes: d.getHours() * 60 + d.getMinutes(),
  };
}

interface PublicBookingViewProps {
  storageMode: StorageMode;
  initialCatalog: PublicBookingCatalog | null;
  initialRubro: ServiceCategory | null;
}

export function PublicBookingView({
  storageMode,
  initialCatalog,
  initialRubro,
}: PublicBookingViewProps) {
  const [activeTab, setActiveTab] = useState<'book' | 'manage'>('book');
  const [catalog, setCatalog] = useState<PublicBookingCatalog | null>(
    initialCatalog
  );
  const [loadingCatalog, setLoadingCatalog] = useState(!initialCatalog);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const workingHours = DEFAULT_WORKING_HOURS;

  // Estado del flujo de reserva
  const [selectedRubro, setSelectedRubro] = useState<ServiceCategory>(
    initialRubro ?? 'Manicura'
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [selectedProfessional, setSelectedProfessional] = useState<string>('');

  const nowDate = new Date();
  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [notes, setNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [confirmedBooking, setConfirmedBooking] =
    useState<PublicBookingRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Estado del flujo de autogestión (consultar / cancelar)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [foundBooking, setFoundBooking] = useState<PublicBookingRecord | null>(
    null
  );
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const reloadCatalog = async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const client = getPublicBookingClient(storageMode);
      const data = await client.fetchCatalog();
      setCatalog(data);
    } catch (error) {
      setCatalogError(
        error instanceof Error
          ? error.message
          : 'No se pudo cargar la disponibilidad'
      );
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    if (initialCatalog) return;
    let cancelled = false;
    const load = async () => {
      try {
        const client = getPublicBookingClient(storageMode);
        const data = await client.fetchCatalog();
        if (!cancelled) {
          setCatalog(data);
          setLoadingCatalog(false);
        }
      } catch (error) {
        if (!cancelled) {
          setCatalogError(
            error instanceof Error
              ? error.message
              : 'No se pudo cargar la disponibilidad'
          );
          setLoadingCatalog(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [initialCatalog, storageMode]);

  const servicesByRubro = useMemo(() => {
    if (!catalog) return [];
    return catalog.services.filter((s) => s.category === selectedRubro);
  }, [catalog, selectedRubro]);

  const professionalsByRubro = useMemo(() => {
    if (!catalog) return [];
    const matched = catalog.staff.filter(
      (m) => m.active && getRoleRubros(m.role).includes(selectedRubro)
    );
    return matched;
  }, [catalog, selectedRubro]);

  const activeService = useMemo(() => {
    if (servicesByRubro.length === 0) return null;
    return (
      servicesByRubro.find((s) => s.id === selectedServiceId) ??
      servicesByRubro[0]
    );
  }, [servicesByRubro, selectedServiceId]);

  const activeProfessional = useMemo(() => {
    if (professionalsByRubro.length === 0) return '';
    const found = professionalsByRubro.find(
      (p) => p.displayName === selectedProfessional
    );
    return found ? found.displayName : professionalsByRubro[0].displayName;
  }, [professionalsByRubro, selectedProfessional]);

  const calendarCells = useMemo(
    () => buildCalendarMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const dayAvailabilityMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof computePublicDayStatus>
    >();
    if (!catalog || !activeService || !activeProfessional) return map;
    const nowInfo = getNowInfo();
    for (const cell of calendarCells) {
      map.set(
        cell.iso,
        computePublicDayStatus(
          cell.iso,
          activeProfessional,
          activeService.duration,
          catalog.busySlots,
          workingHours,
          nowInfo
        )
      );
    }
    return map;
  }, [catalog, activeService, activeProfessional, calendarCells, workingHours]);

  // Elige automáticamente el primer día disponible si todavía no eligió uno válido
  const effectiveDate = useMemo(() => {
    if (selectedDate) {
      const info = dayAvailabilityMap.get(selectedDate);
      if (!info || info.status === 'available') {
        return selectedDate;
      }
    }
    const firstAvailable = calendarCells.find(
      (c) =>
        c.inCurrentMonth &&
        dayAvailabilityMap.get(c.iso)?.status === 'available'
    );
    return firstAvailable?.iso ?? '';
  }, [selectedDate, calendarCells, dayAvailabilityMap]);

  const availableTimes = useMemo(() => {
    if (!catalog || !activeService || !activeProfessional || !effectiveDate) {
      return [];
    }
    return generateBookableStartTimes(
      effectiveDate,
      activeProfessional,
      activeService.duration,
      catalog.busySlots,
      workingHours,
      getNowInfo()
    );
  }, [catalog, activeService, activeProfessional, effectiveDate, workingHours]);

  const effectiveTime = availableTimes.includes(selectedTime)
    ? selectedTime
    : availableTimes[0] ?? '';

  const handleSelectRubro = (rubro: ServiceCategory) => {
    setSelectedRubro(rubro);
    setSelectedServiceId('');
    setSelectedProfessional('');
    setSelectedDate('');
    setSelectedTime('');
    setBookingError(null);
  };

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

  const handleConfirmBooking = async (event: FormEvent) => {
    event.preventDefault();
    setBookingError(null);

    if (!activeService || !activeProfessional || !effectiveDate || !effectiveTime) {
      setBookingError(
        'Seleccioná servicio, día y horario disponible para continuar.'
      );
      return;
    }

    const parsed = publicBookingCreateSchema.safeParse({
      serviceId: activeService.id,
      professional: activeProfessional,
      date: effectiveDate,
      time: effectiveTime,
      clientName,
      phone,
      instagram,
      notes,
    });

    if (!parsed.success) {
      setBookingError(
        parsed.error.issues[0]?.message ?? 'Revisá los datos ingresados'
      );
      return;
    }

    setSubmittingBooking(true);
    try {
      const client = getPublicBookingClient(storageMode);
      const record = await client.createBooking(parsed.data);
      setConfirmedBooking(record);
      setLookupCode(record.bookingCode);
      setLookupPhone(parsed.data.phone);
      toast.success('¡Tu turno quedó confirmado!');
      await reloadCatalog();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No pudimos confirmar tu turno. Intentá nuevamente.';
      setBookingError(msg);
      // Si hubo conflicto de horario, refrescamos la grilla al instante
      await reloadCatalog();
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success('Código copiado');
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error('No se pudo copiar automáticamente');
    }
  };

  const handleStartNewBooking = () => {
    setConfirmedBooking(null);
    setSelectedTime('');
    setNotes('');
    setBookingError(null);
  };

  const handleLookup = async (event: FormEvent) => {
    event.preventDefault();
    setLookupError(null);
    setFoundBooking(null);
    setConfirmingCancel(false);

    const parsed = publicBookingLookupSchema.safeParse({
      bookingCode: lookupCode,
      phone: lookupPhone,
    });

    if (!parsed.success) {
      setLookupError(
        parsed.error.issues[0]?.message ?? 'Revisá el código y teléfono'
      );
      return;
    }

    setLookingUp(true);
    try {
      const client = getPublicBookingClient(storageMode);
      const record = await client.lookupBooking(parsed.data);
      setFoundBooking(record);
    } catch (error) {
      setLookupError(
        error instanceof Error
          ? error.message
          : 'No encontramos un turno con esos datos.'
      );
    } finally {
      setLookingUp(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!foundBooking) return;
    setCancelling(true);
    setLookupError(null);
    try {
      const client = getPublicBookingClient(storageMode);
      const updated = await client.cancelBooking({
        bookingCode: foundBooking.bookingCode,
        phone: lookupPhone,
      });
      setFoundBooking(updated);
      setConfirmingCancel(false);
      toast.success('Turno cancelado correctamente');
      await reloadCatalog();
    } catch (error) {
      setLookupError(
        error instanceof Error
          ? error.message
          : 'No pudimos cancelar el turno.'
      );
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="min-h-screen bg-beige-50 text-ink-primary pb-14 relative overflow-x-hidden">
      {/* Acentos suaves de fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -right-28 w-96 h-96 rounded-full bg-blush-100/45 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -left-28 w-96 h-96 rounded-full bg-beige-200/45 blur-3xl"
      />

      {/* Cabecera pública */}
      <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-beige-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blush-50 to-blush-100 border border-blush-200/70 flex items-center justify-center text-blush-400 shadow-xs shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-ink-primary leading-none">
                {BRAND.name}
              </h1>
              <p className="text-[11px] uppercase tracking-widest text-ink-secondary mt-1">
                {BRAND.subtitle} • Turnos Online
              </p>
            </div>
          </div>

          {/* Selector de pestaña: Pedir turno vs Gestionar mi turno */}
          <div className="inline-flex bg-beige-50 p-1 rounded-2xl border border-beige-200/80 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('book')}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-semibold transition-colors',
                activeTab === 'book'
                  ? 'bg-white text-ink-primary shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              Pedir un turno
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-semibold transition-colors',
                activeTab === 'manage'
                  ? 'bg-white text-ink-primary shadow-xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              )}
            >
              Gestionar mi turno
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 relative z-10">
        {activeTab === 'book' ? (
          confirmedBooking ? (
            /* Pantalla de confirmación */
            <div className="max-w-xl mx-auto bg-white rounded-3xl border border-beige-100 shadow-card overflow-hidden view-fade-in">
              <div className="px-7 py-8 text-center bg-gradient-to-b from-emerald-50/70 to-white border-b border-beige-100">
                <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink-primary">
                  ¡Turno confirmado!
                </h2>
                <p className="text-sm text-ink-secondary mt-2">
                  Te esperamos en {BRAND.name}, {confirmedBooking.clientName}.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                {/* Código de reserva */}
                <div className="p-4 rounded-2xl bg-blush-50/60 border border-blush-200/80 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-blush-400">
                      Tu código de reserva
                    </p>
                    <p className="font-mono text-2xl font-bold text-ink-primary tracking-wider mt-0.5">
                      {confirmedBooking.bookingCode}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyCode(confirmedBooking.bookingCode)}
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-blush-400" />
                        <span>Copiar</span>
                      </>
                    )}
                  </Button>
                </div>

                {/* Detalle del turno */}
                <div className="p-5 rounded-2xl bg-beige-50/80 border border-beige-100 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Servicio</span>
                    <span className="font-semibold text-ink-primary text-right">
                      {confirmedBooking.serviceName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Rubro</span>
                    <CategoryBadge category={confirmedBooking.serviceCategory} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Profesional</span>
                    <span className="font-semibold text-ink-primary">
                      {confirmedBooking.professional}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Fecha</span>
                    <span className="font-semibold text-ink-primary capitalize text-right">
                      {formatReadableDate(confirmedBooking.date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Horario</span>
                    <span className="font-semibold text-ink-primary tabular-nums">
                      {confirmedBooking.time} hs ({confirmedBooking.duration}{' '}
                      min)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-beige-200/70">
                    <span className="text-ink-secondary">Valor estimado</span>
                    <span className="font-serif text-lg font-semibold text-ink-primary tabular-nums">
                      {formatARS(confirmedBooking.price)}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-ink-secondary text-center leading-relaxed">
                  Guardá tu código <strong>{confirmedBooking.bookingCode}</strong>
                  . Si necesitás consultar o cancelar tu turno, podés hacerlo
                  desde la pestaña <strong>Gestionar mi turno</strong> usando
                  este código y tu WhatsApp.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setFoundBooking(confirmedBooking);
                      setActiveTab('manage');
                    }}
                    className="flex-1"
                  >
                    Gestionar este turno
                  </Button>
                  <Button onClick={handleStartNewBooking} className="flex-1">
                    Pedir otro turno
                  </Button>
                </div>
              </div>
            </div>
          ) : loadingCatalog ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 rounded-3xl bg-white/80 border border-beige-100" />
              <div className="h-72 rounded-3xl bg-white/80 border border-beige-100" />
            </div>
          ) : catalogError ? (
            <div className="bg-white rounded-3xl p-10 border border-beige-100 text-center space-y-4 max-w-md mx-auto">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <p className="text-sm text-ink-secondary">{catalogError}</p>
              <Button onClick={() => void reloadCatalog()}>
                <RefreshCw className="w-4 h-4" />
                <span>Reintentar</span>
              </Button>
            </div>
          ) : (
            <form
              onSubmit={handleConfirmBooking}
              className="space-y-6 view-fade-in"
            >
              {/* Paso 1: Rubro y Servicio */}
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-beige-100 shadow-soft space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-blush-50 border border-blush-200 text-blush-400 font-serif font-bold text-sm flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink-primary">
                        Elegí el servicio
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        Seleccioná el rubro y el tratamiento que querés reservar
                      </p>
                    </div>
                  </div>

                  {/* Selector de rubro */}
                  <div className="inline-flex bg-beige-50 p-1 rounded-2xl border border-beige-200/70 self-start">
                    {(['Manicura', 'Peluquería'] as ServiceCategory[]).map(
                      (rubro) => (
                        <button
                          key={rubro}
                          type="button"
                          onClick={() => handleSelectRubro(rubro)}
                          className={cn(
                            'px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5',
                            selectedRubro === rubro
                              ? 'bg-blush-300 text-white shadow-xs'
                              : 'text-ink-secondary hover:text-ink-primary'
                          )}
                        >
                          {rubro === 'Manicura' ? (
                            <Sparkles className="w-3.5 h-3.5" />
                          ) : (
                            <Scissors className="w-3.5 h-3.5" />
                          )}
                          <span>{rubro}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {servicesByRubro.length === 0 ? (
                  <p className="text-sm text-ink-secondary py-6 text-center">
                    No hay servicios disponibles en {selectedRubro} en este
                    momento.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {servicesByRubro.map((srv) => {
                      const isSelected = activeService?.id === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => {
                            setSelectedServiceId(srv.id);
                            setSelectedTime('');
                            setBookingError(null);
                          }}
                          className={cn(
                            'p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2.5',
                            isSelected
                              ? 'border-blush-300 bg-blush-50/50 ring-2 ring-blush-200/70 shadow-xs'
                              : 'border-beige-200/80 bg-white hover:border-blush-200 hover:bg-beige-50/40'
                          )}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-sm text-ink-primary">
                                {srv.name}
                              </span>
                              <span className="font-serif font-semibold text-sm text-ink-primary tabular-nums shrink-0">
                                {formatARS(srv.price)}
                              </span>
                            </div>
                            {srv.desc ? (
                              <p className="text-xs text-ink-secondary mt-1 line-clamp-2">
                                {srv.desc}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-ink-muted">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-blush-300" />
                              {srv.duration} min
                            </span>
                            {isSelected ? (
                              <span className="text-blush-400 font-semibold">
                                Seleccionado
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Paso 2: Profesional, Día y Horario */}
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-beige-100 shadow-soft space-y-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-blush-50 border border-blush-200 text-blush-400 font-serif font-bold text-sm flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div>
                    <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink-primary">
                      Elegí día y horario
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      Horarios disponibles en tiempo real para{' '}
                      <strong>{activeService?.name ?? selectedRubro}</strong> (
                      {activeService?.duration ?? 60} min)
                    </p>
                  </div>
                </div>

                {/* Profesional */}
                {professionalsByRubro.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink-secondary mr-1">
                      Profesional:
                    </span>
                    {professionalsByRubro.map((prof) => {
                      const active = activeProfessional === prof.displayName;
                      return (
                        <button
                          key={prof.id}
                          type="button"
                          onClick={() => {
                            setSelectedProfessional(prof.displayName);
                            setSelectedTime('');
                          }}
                          className={cn(
                            'inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold border transition-colors',
                            active
                              ? 'bg-blush-50 border-blush-300 text-blush-400'
                              : 'bg-beige-50 border-beige-200 text-ink-secondary hover:text-ink-primary'
                          )}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>{prof.displayName}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-3.5 rounded-2xl">
                    No hay profesionales activas asignadas a {selectedRubro} en
                    este momento.
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Calendario de días */}
                  <div className="md:col-span-6 p-4 rounded-2xl bg-beige-50/50 border border-beige-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-base font-semibold text-ink-primary">
                        {MONTHS[viewMonth]} {viewYear}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handlePrevMonth}
                          aria-label="Mes anterior"
                          className="p-1.5 rounded-xl text-ink-secondary hover:bg-white transition-colors"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextMonth}
                          aria-label="Mes siguiente"
                          className="p-1.5 rounded-xl text-ink-secondary hover:bg-white transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1">
                      {WEEKDAYS.map((wd) => (
                        <div
                          key={wd}
                          className="text-center text-[10px] font-semibold uppercase text-ink-muted py-1"
                        >
                          {wd}
                        </div>
                      ))}

                      {calendarCells.map((cell) => {
                        const info = dayAvailabilityMap.get(cell.iso);
                        const status = info?.status ?? 'past';
                        const isClickable =
                          cell.inCurrentMonth && status === 'available';
                        const isSelected = effectiveDate === cell.iso;

                        return (
                          <button
                            key={cell.iso}
                            type="button"
                            disabled={!isClickable}
                            onClick={() => {
                              setSelectedDate(cell.iso);
                              setSelectedTime('');
                            }}
                            title={
                              status === 'available'
                                ? `${formatDateAR(cell.iso)} — Disponible (${info?.slotsCount ?? 0} horarios)`
                                : status === 'full'
                                  ? `${formatDateAR(cell.iso)} — Completo (sin cupos)`
                                  : status === 'closed'
                                    ? `${formatDateAR(cell.iso)} — Cerrado`
                                    : formatDateAR(cell.iso)
                            }
                            className={cn(
                              'h-11 rounded-xl border flex flex-col items-center justify-center text-xs font-semibold transition-all tabular-nums',
                              !cell.inCurrentMonth && 'opacity-25 border-transparent',
                              cell.inCurrentMonth &&
                                status === 'available' &&
                                'bg-white border-emerald-200/80 text-ink-primary hover:border-blush-300 hover:bg-blush-50/40',
                              cell.inCurrentMonth &&
                                status === 'full' &&
                                'bg-rose-50 border-rose-200 text-rose-500 cursor-not-allowed',
                              cell.inCurrentMonth &&
                                (status === 'closed' || status === 'past') &&
                                'bg-beige-100/50 border-transparent text-ink-muted/60 cursor-not-allowed',
                              isSelected &&
                                'bg-blush-300 border-blush-400 text-white hover:bg-blush-400 shadow-blush'
                            )}
                          >
                            <span>{cell.day}</span>
                            {cell.inCurrentMonth && status === 'available' ? (
                              <span
                                className={cn(
                                  'w-1.5 h-1.5 rounded-full mt-0.5',
                                  isSelected ? 'bg-white' : 'bg-emerald-400'
                                )}
                              />
                            ) : cell.inCurrentMonth && status === 'full' ? (
                              <span className="text-[8px] font-bold uppercase leading-none mt-0.5">
                                Lleno
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-beige-200/60 text-[11px] text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        Disponible
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-400" />
                        Sin cupos
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-beige-300" />
                        Cerrado
                      </span>
                    </div>
                  </div>

                  {/* Horarios disponibles del día seleccionado */}
                  <div className="md:col-span-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          Horarios libres
                        </p>
                        <p className="text-sm font-semibold text-ink-primary capitalize">
                          {effectiveDate
                            ? formatReadableDate(effectiveDate)
                            : 'Seleccioná un día disponible'}
                        </p>
                      </div>
                      <span className="text-[11px] text-ink-muted">
                        {DEFAULT_WORKING_HOURS.startHour}–
                        {DEFAULT_WORKING_HOURS.endHour}
                      </span>
                    </div>

                    {availableTimes.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-beige-50/70 border border-beige-100 text-center space-y-2">
                        <CalendarX2 className="w-7 h-7 text-ink-muted mx-auto" />
                        <p className="text-xs text-ink-secondary">
                          No quedan horarios disponibles en este día para este
                          servicio. Probá eligiendo otra fecha en verde.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                        {availableTimes.map((timeOption) => {
                          const active = effectiveTime === timeOption;
                          return (
                            <button
                              key={timeOption}
                              type="button"
                              onClick={() => setSelectedTime(timeOption)}
                              className={cn(
                                'py-2.5 px-2 rounded-2xl text-xs font-semibold border transition-all tabular-nums',
                                active
                                  ? 'bg-blush-300 border-blush-400 text-white shadow-blush'
                                  : 'bg-white border-beige-200 text-ink-primary hover:border-blush-300 hover:bg-blush-50/40'
                              )}
                            >
                              {timeOption}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Paso 3: Datos personales y confirmación */}
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-beige-100 shadow-soft space-y-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-blush-50 border border-blush-200 text-blush-400 font-serif font-bold text-sm flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div>
                    <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink-primary">
                      Completá tus datos
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      Tu turno se confirma automáticamente al finalizar
                    </p>
                  </div>
                </div>

                {bookingError ? (
                  <div
                    role="alert"
                    className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                  >
                    {bookingError}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pub-name" className={LABEL_CLASS}>
                      Nombre y apellido *
                    </label>
                    <input
                      id="pub-name"
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Ej: Martina Gómez"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="pub-phone" className={LABEL_CLASS}>
                      WhatsApp / Teléfono *
                    </label>
                    <input
                      id="pub-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Ej: 11 5482-9101"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pub-ig" className={LABEL_CLASS}>
                      Instagram (opcional)
                    </label>
                    <input
                      id="pub-ig"
                      type="text"
                      value={instagram}
                      onChange={(e) => setInstagram(e.target.value)}
                      placeholder="@tuusuario"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="pub-notes" className={LABEL_CLASS}>
                      Comentarios o referencia (opcional)
                    </label>
                    <input
                      id="pub-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej: French milky, retoque de raíz..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Resumen antes de confirmar */}
                {activeService && effectiveDate && effectiveTime ? (
                  <div className="p-4 rounded-2xl bg-beige-50/80 border border-beige-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-ink-primary">
                        {activeService.name} con {activeProfessional}
                      </p>
                      <p className="text-xs text-ink-secondary capitalize">
                        <Calendar className="w-3.5 h-3.5 inline mr-1 text-blush-400 -mt-0.5" />
                        {formatReadableDate(effectiveDate)} •{' '}
                        <strong className="text-ink-primary tabular-nums">
                          {effectiveTime} hs
                        </strong>{' '}
                        ({activeService.duration} min)
                      </p>
                    </div>
                    <span className="font-serif text-xl font-semibold text-ink-primary tabular-nums shrink-0">
                      {formatARS(activeService.price)}
                    </span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  disabled={
                    submittingBooking ||
                    !activeService ||
                    !activeProfessional ||
                    !effectiveDate ||
                    !effectiveTime
                  }
                  className="w-full py-3.5 text-sm"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  <span>
                    {submittingBooking
                      ? 'Confirmando turno...'
                      : 'Confirmar turno'}
                  </span>
                </Button>
              </section>
            </form>
          )
        ) : (
          /* Pestaña 2: Gestionar mi turno */
          <div className="max-w-xl mx-auto space-y-5 view-fade-in">
            <form
              onSubmit={handleLookup}
              className="bg-white rounded-3xl p-6 sm:p-7 border border-beige-100 shadow-soft space-y-4"
            >
              <div>
                <h2 className="font-serif text-xl font-semibold text-ink-primary">
                  Consultá o cancelá tu turno
                </h2>
                <p className="text-xs text-ink-secondary mt-1">
                  Ingresá el código de reserva y el número de WhatsApp con el
                  que agendaste.
                </p>
              </div>

              {lookupError ? (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                >
                  {lookupError}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="lookup-code" className={LABEL_CLASS}>
                    Código de reserva *
                  </label>
                  <input
                    id="lookup-code"
                    type="text"
                    required
                    value={lookupCode}
                    onChange={(e) =>
                      setLookupCode(e.target.value.toUpperCase())
                    }
                    placeholder="Ej: ANG-7K4M"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </div>
                <div>
                  <label htmlFor="lookup-phone" className={LABEL_CLASS}>
                    WhatsApp / Teléfono *
                  </label>
                  <input
                    id="lookup-phone"
                    type="tel"
                    required
                    value={lookupPhone}
                    onChange={(e) => setLookupPhone(e.target.value)}
                    placeholder="Ej: 11 5482-9101"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <Button type="submit" disabled={lookingUp} className="w-full py-3">
                <Search className="w-4 h-4" />
                <span>{lookingUp ? 'Buscando...' : 'Buscar mi turno'}</span>
              </Button>
            </form>

            {foundBooking ? (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-beige-100 shadow-soft space-y-5 view-fade-in">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-ink-muted">
                      {foundBooking.bookingCode}
                    </p>
                    <h3 className="font-serif text-xl font-semibold text-ink-primary mt-0.5">
                      {foundBooking.serviceName}
                    </h3>
                  </div>
                  <StatusBadge status={foundBooking.status} />
                </div>

                <div className="p-4 rounded-2xl bg-beige-50/80 border border-beige-100 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Clienta</span>
                    <span className="font-semibold text-ink-primary">
                      {foundBooking.clientName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Rubro</span>
                    <CategoryBadge category={foundBooking.serviceCategory} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Profesional</span>
                    <span className="font-semibold text-ink-primary">
                      {foundBooking.professional}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Fecha</span>
                    <span className="font-semibold text-ink-primary capitalize text-right">
                      {formatReadableDate(foundBooking.date)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Horario</span>
                    <span className="font-semibold text-ink-primary tabular-nums">
                      {foundBooking.time} hs ({foundBooking.duration} min)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-ink-secondary">Valor estimado</span>
                    <span className="font-serif font-semibold text-ink-primary tabular-nums">
                      {formatARS(foundBooking.price)}
                    </span>
                  </div>
                </div>

                {foundBooking.status === 'Confirmado' ||
                foundBooking.status === 'En Atención' ? (
                  confirmingCancel ? (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
                      <p className="text-xs font-medium text-rose-800">
                        ¿Segura que querés cancelar este turno? El horario
                        quedará liberado de inmediato.
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={cancelling}
                          onClick={() => setConfirmingCancel(false)}
                          className="flex-1"
                        >
                          Mantener turno
                        </Button>
                        <Button
                          size="sm"
                          disabled={cancelling}
                          onClick={() => void handleCancelBooking()}
                          className="flex-1 bg-rose-600 hover:bg-rose-700 shadow-none"
                        >
                          {cancelling ? 'Cancelando...' : 'Sí, cancelar turno'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <Button
                        variant="secondary"
                        onClick={() => setConfirmingCancel(true)}
                        className="flex-1 text-rose-600 border-rose-200 hover:bg-rose-50"
                      >
                        <CalendarX2 className="w-4 h-4" />
                        <span>Cancelar mi turno</span>
                      </Button>
                      <Button
                        onClick={() => {
                          handleStartNewBooking();
                          setActiveTab('book');
                        }}
                        className="flex-1"
                      >
                        Pedir otro turno
                      </Button>
                    </div>
                  )
                ) : (
                  <Button
                    onClick={() => {
                      handleStartNewBooking();
                      setActiveTab('book');
                    }}
                    className="w-full"
                  >
                    Reservar un nuevo turno
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
