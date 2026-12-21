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
  ExternalLink,
  Layers,
  MapPin,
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
  computeComboDayAvailability,
  computePublicDayStatus,
  filterNonOverlappingTimes,
  generateBookableStartTimes,
  getDayScheduleForDate,
  minutesToTime,
  normalizeWeeklySchedule,
  pickRecommendedSecondTime,
  summarizeWeeklySchedule,
  timeToMinutes,
  type PublicDayStatus,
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
  publicBookingComboCreateSchema,
  publicBookingCreateSchema,
  publicBookingLookupSchema,
} from '@/lib/validators';
import type {
  PublicBookingCatalog,
  PublicBookingMode,
  PublicBookingRecord,
  PublicBookingResult,
  Service,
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

function formatEndTime(startHHMM: string, durationMin: number): string {
  return minutesToTime(timeToMinutes(startHHMM) + Math.max(15, durationMin));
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
  initialRubro: PublicBookingMode | null;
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
  const schedule = useMemo(
    () => normalizeWeeklySchedule(catalog?.schedule),
    [catalog]
  );
  const blockedDates = useMemo(
    () => catalog?.blockedDates ?? [],
    [catalog]
  );

  // Modo elegido: Manicura, Peluquería o Ambas
  const [bookingMode, setBookingMode] = useState<PublicBookingMode>(
    initialRubro ?? 'Manicura'
  );

  // Selecciones independientes por rubro (se reutilizan tanto en modo simple como en Ambas)
  const [manicuraServiceId, setManicuraServiceId] = useState<string>('');
  const [peluqueriaServiceId, setPeluqueriaServiceId] = useState<string>('');
  const [manicuraProf, setManicuraProf] = useState<string>('');
  const [peluqueriaProf, setPeluqueriaProf] = useState<string>('');

  const nowDate = new Date();
  const [viewYear, setViewYear] = useState(nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [manicuraTime, setManicuraTime] = useState<string>('');
  const [peluqueriaTime, setPeluqueriaTime] = useState<string>('');

  // Datos de la clienta
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [instagram, setInstagram] = useState('');
  const [notes, setNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [confirmedResult, setConfirmedResult] =
    useState<PublicBookingResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Autogestión (consultar / cancelar)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [foundBookings, setFoundBookings] = useState<PublicBookingRecord[]>([]);
  const [confirmingCancelCode, setConfirmingCancelCode] = useState<
    string | null
  >(null);
  const [cancellingCode, setCancellingCode] = useState<string | null>(null);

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

  const manicuraServices = useMemo(
    () => (catalog?.services ?? []).filter((s) => s.category === 'Manicura'),
    [catalog]
  );
  const peluqueriaServices = useMemo(
    () => (catalog?.services ?? []).filter((s) => s.category === 'Peluquería'),
    [catalog]
  );

  const manicuraStaff = useMemo(
    () =>
      (catalog?.staff ?? []).filter(
        (m) => m.active && getRoleRubros(m.role).includes('Manicura')
      ),
    [catalog]
  );
  const peluqueriaStaff = useMemo(
    () =>
      (catalog?.staff ?? []).filter(
        (m) => m.active && getRoleRubros(m.role).includes('Peluquería')
      ),
    [catalog]
  );

  const activeManicuraService: Service | null =
    manicuraServices.find((s) => s.id === manicuraServiceId) ??
    manicuraServices[0] ??
    null;

  const activePeluqueriaService: Service | null =
    peluqueriaServices.find((s) => s.id === peluqueriaServiceId) ??
    peluqueriaServices[0] ??
    null;

  const activeManicuraProf =
    manicuraStaff.find((p) => p.displayName === manicuraProf)?.displayName ??
    manicuraStaff[0]?.displayName ??
    '';

  const activePeluqueriaProf =
    peluqueriaStaff.find((p) => p.displayName === peluqueriaProf)
      ?.displayName ??
    peluqueriaStaff[0]?.displayName ??
    '';

  const isCombo = bookingMode === 'Ambas';

  const calendarCells = useMemo(
    () => buildCalendarMonthCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Calcula disponibilidad mensual según modo (Manicura, Peluquería o Ambas)
  const dayAvailabilityMap = useMemo(() => {
    const map = new Map<
      string,
      {
        status: PublicDayStatus;
        slotsCount: number;
        blockReason?: string | null;
      }
    >();
    if (!catalog) return map;
    const nowInfo = getNowInfo();

    if (bookingMode === 'Ambas') {
      if (
        !activeManicuraService ||
        !activePeluqueriaService ||
        !activeManicuraProf ||
        !activePeluqueriaProf
      ) {
        return map;
      }
      for (const cell of calendarCells) {
        const combo = computeComboDayAvailability(
          cell.iso,
          {
            professional: activeManicuraProf,
            duration: activeManicuraService.duration,
          },
          {
            professional: activePeluqueriaProf,
            duration: activePeluqueriaService.duration,
          },
          catalog.busySlots,
          schedule,
          blockedDates,
          nowInfo
        );
        map.set(cell.iso, {
          status: combo.status,
          slotsCount: combo.slotsCount,
          blockReason: combo.blockReason,
        });
      }
      return map;
    }

    const singleService =
      bookingMode === 'Manicura'
        ? activeManicuraService
        : activePeluqueriaService;
    const singleProf =
      bookingMode === 'Manicura' ? activeManicuraProf : activePeluqueriaProf;

    if (!singleService || !singleProf) return map;

    for (const cell of calendarCells) {
      map.set(
        cell.iso,
        computePublicDayStatus(
          cell.iso,
          singleProf,
          singleService.duration,
          catalog.busySlots,
          schedule,
          blockedDates,
          nowInfo
        )
      );
    }
    return map;
  }, [
    catalog,
    bookingMode,
    activeManicuraService,
    activePeluqueriaService,
    activeManicuraProf,
    activePeluqueriaProf,
    calendarCells,
    schedule,
    blockedDates,
  ]);

  // Selecciona automáticamente el primer día disponible si todavía no eligió uno válido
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

  // Horarios disponibles del día seleccionado (simple o combo)
  const daySlots = useMemo(() => {
    if (!catalog || !effectiveDate) {
      return {
        manicuraTimes: [] as string[],
        peluqueriaAllTimes: [] as string[],
      };
    }
    const nowInfo = getNowInfo();

    if (bookingMode === 'Ambas') {
      if (
        !activeManicuraService ||
        !activePeluqueriaService ||
        !activeManicuraProf ||
        !activePeluqueriaProf
      ) {
        return { manicuraTimes: [], peluqueriaAllTimes: [] };
      }
      const combo = computeComboDayAvailability(
        effectiveDate,
        {
          professional: activeManicuraProf,
          duration: activeManicuraService.duration,
        },
        {
          professional: activePeluqueriaProf,
          duration: activePeluqueriaService.duration,
        },
        catalog.busySlots,
        schedule,
        blockedDates,
        nowInfo
      );
      return {
        manicuraTimes: combo.firstTimes,
        peluqueriaAllTimes: combo.secondAllTimes,
      };
    }

    if (bookingMode === 'Manicura') {
      if (!activeManicuraService || !activeManicuraProf) {
        return { manicuraTimes: [], peluqueriaAllTimes: [] };
      }
      return {
        manicuraTimes: generateBookableStartTimes(
          effectiveDate,
          activeManicuraProf,
          activeManicuraService.duration,
          catalog.busySlots,
          schedule,
          blockedDates,
          nowInfo
        ),
        peluqueriaAllTimes: [],
      };
    }

    if (!activePeluqueriaService || !activePeluqueriaProf) {
      return { manicuraTimes: [], peluqueriaAllTimes: [] };
    }
    return {
      manicuraTimes: [],
      peluqueriaAllTimes: generateBookableStartTimes(
        effectiveDate,
        activePeluqueriaProf,
        activePeluqueriaService.duration,
        catalog.busySlots,
        schedule,
        blockedDates,
        nowInfo
      ),
    };
  }, [
    catalog,
    effectiveDate,
    bookingMode,
    activeManicuraService,
    activePeluqueriaService,
    activeManicuraProf,
    activePeluqueriaProf,
    schedule,
    blockedDates,
  ]);

  const effectiveManicuraTime = daySlots.manicuraTimes.includes(manicuraTime)
    ? manicuraTime
    : daySlots.manicuraTimes[0] ?? '';

  // En modo Ambas, filtra los horarios de Peluquería para que NO se superpongan con Manicura
  const compatiblePeluqueriaTimes = useMemo(() => {
    if (bookingMode !== 'Ambas') return daySlots.peluqueriaAllTimes;
    if (!activeManicuraService || !activePeluqueriaService) return [];
    return filterNonOverlappingTimes(
      effectiveManicuraTime,
      activeManicuraService.duration,
      daySlots.peluqueriaAllTimes,
      activePeluqueriaService.duration
    );
  }, [
    bookingMode,
    daySlots.peluqueriaAllTimes,
    effectiveManicuraTime,
    activeManicuraService,
    activePeluqueriaService,
  ]);

  const recommendedPeluqueriaTime = useMemo(() => {
    if (bookingMode !== 'Ambas' || !activeManicuraService) {
      return compatiblePeluqueriaTimes[0] ?? '';
    }
    return pickRecommendedSecondTime(
      effectiveManicuraTime,
      activeManicuraService.duration,
      compatiblePeluqueriaTimes
    );
  }, [
    bookingMode,
    activeManicuraService,
    effectiveManicuraTime,
    compatiblePeluqueriaTimes,
  ]);

  const effectivePeluqueriaTime = compatiblePeluqueriaTimes.includes(
    peluqueriaTime
  )
    ? peluqueriaTime
    : recommendedPeluqueriaTime;

  const canSubmit = (() => {
    if (!effectiveDate) return false;
    if (bookingMode === 'Manicura') {
      return Boolean(
        activeManicuraService && activeManicuraProf && effectiveManicuraTime
      );
    }
    if (bookingMode === 'Peluquería') {
      return Boolean(
        activePeluqueriaService &&
          activePeluqueriaProf &&
          effectivePeluqueriaTime
      );
    }
    return Boolean(
      activeManicuraService &&
        activePeluqueriaService &&
        activeManicuraProf &&
        activePeluqueriaProf &&
        effectiveManicuraTime &&
        effectivePeluqueriaTime
    );
  })();

  // Resumen cronológico para el Paso 3
  const summaryItems = useMemo(() => {
    const list: Array<{
      rubro: 'Manicura' | 'Peluquería';
      service: Service;
      professional: string;
      time: string;
    }> = [];

    if (
      (bookingMode === 'Manicura' || bookingMode === 'Ambas') &&
      activeManicuraService &&
      activeManicuraProf &&
      effectiveManicuraTime
    ) {
      list.push({
        rubro: 'Manicura',
        service: activeManicuraService,
        professional: activeManicuraProf,
        time: effectiveManicuraTime,
      });
    }

    if (
      (bookingMode === 'Peluquería' || bookingMode === 'Ambas') &&
      activePeluqueriaService &&
      activePeluqueriaProf &&
      effectivePeluqueriaTime
    ) {
      list.push({
        rubro: 'Peluquería',
        service: activePeluqueriaService,
        professional: activePeluqueriaProf,
        time: effectivePeluqueriaTime,
      });
    }

    return list.toSorted((a, b) => a.time.localeCompare(b.time));
  }, [
    bookingMode,
    activeManicuraService,
    activeManicuraProf,
    effectiveManicuraTime,
    activePeluqueriaService,
    activePeluqueriaProf,
    effectivePeluqueriaTime,
  ]);

  const totalEstimatedPrice = summaryItems.reduce(
    (sum, item) => sum + item.service.price,
    0
  );

  const handleSelectMode = (mode: PublicBookingMode) => {
    setBookingMode(mode);
    setSelectedDate('');
    setManicuraTime('');
    setPeluqueriaTime('');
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

    if (!canSubmit || !effectiveDate) {
      setBookingError(
        'Seleccioná servicio, día y horario disponible para continuar.'
      );
      return;
    }

    let validatedPayload;
    if (bookingMode === 'Ambas') {
      const parsed = publicBookingComboCreateSchema.safeParse({
        date: effectiveDate,
        items: [
          {
            serviceId: activeManicuraService!.id,
            professional: activeManicuraProf,
            time: effectiveManicuraTime,
          },
          {
            serviceId: activePeluqueriaService!.id,
            professional: activePeluqueriaProf,
            time: effectivePeluqueriaTime,
          },
        ],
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
      validatedPayload = parsed.data;
    } else {
      const targetService =
        bookingMode === 'Manicura'
          ? activeManicuraService!
          : activePeluqueriaService!;
      const targetProf =
        bookingMode === 'Manicura' ? activeManicuraProf : activePeluqueriaProf;
      const targetTime =
        bookingMode === 'Manicura'
          ? effectiveManicuraTime
          : effectivePeluqueriaTime;

      const parsed = publicBookingCreateSchema.safeParse({
        serviceId: targetService.id,
        professional: targetProf,
        date: effectiveDate,
        time: targetTime,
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
      validatedPayload = parsed.data;
    }

    setSubmittingBooking(true);
    try {
      const client = getPublicBookingClient(storageMode);
      const result = await client.createBooking(validatedPayload);
      setConfirmedResult(result);
      setLookupCode(result.groupCode);
      setLookupPhone(validatedPayload.phone);
      toast.success(
        result.bookings.length > 1
          ? '¡Tus dos turnos quedaron confirmados!'
          : '¡Tu turno quedó confirmado!'
      );
      await reloadCatalog();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No pudimos confirmar tu turno. Intentá nuevamente.';
      setBookingError(msg);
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
    setConfirmedResult(null);
    setManicuraTime('');
    setPeluqueriaTime('');
    setNotes('');
    setBookingError(null);
  };

  const handleLookup = async (event: FormEvent) => {
    event.preventDefault();
    setLookupError(null);
    setFoundBookings([]);
    setConfirmingCancelCode(null);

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
      const records = await client.lookupBookings(parsed.data);
      setFoundBookings(records);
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

  const handleCancelSingleBooking = async (bookingCode: string) => {
    setCancellingCode(bookingCode);
    setLookupError(null);
    try {
      const client = getPublicBookingClient(storageMode);
      const updated = await client.cancelBooking({
        bookingCode,
        phone: lookupPhone,
      });
      setFoundBookings((prev) =>
        prev.map((b) => (b.bookingCode === bookingCode ? updated : b))
      );
      setConfirmingCancelCode(null);
      toast.success('Turno cancelado correctamente');
      await reloadCatalog();
    } catch (error) {
      setLookupError(
        error instanceof Error
          ? error.message
          : 'No pudimos cancelar el turno.'
      );
    } finally {
      setCancellingCode(null);
    }
  };

  const renderServiceGrid = (
    list: Service[],
    activeId: string | undefined,
    onSelect: (id: string) => void
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {list.map((srv) => {
        const isSelected = activeId === srv.id;
        return (
          <button
            key={srv.id}
            type="button"
            onClick={() => {
              onSelect(srv.id);
              setManicuraTime('');
              setPeluqueriaTime('');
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
  );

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
              <a
                href={BRAND.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-blush-400 transition-colors mt-1"
              >
                <MapPin className="w-3 h-3 text-blush-400 shrink-0" />
                <span>{BRAND.address}</span>
              </a>
            </div>
          </div>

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
          confirmedResult ? (
            /* Pantalla de confirmación (simple o combo) */
            <div className="max-w-xl mx-auto bg-white rounded-3xl border border-beige-100 shadow-card overflow-hidden view-fade-in">
              <div className="px-7 py-8 text-center bg-gradient-to-b from-emerald-50/70 to-white border-b border-beige-100">
                <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ink-primary">
                  {confirmedResult.bookings.length > 1
                    ? '¡Tus turnos quedaron confirmados!'
                    : '¡Turno confirmado!'}
                </h2>
                <p className="text-sm text-ink-secondary mt-2">
                  Te esperamos en {BRAND.name},{' '}
                  {confirmedResult.bookings[0]?.clientName}.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-5">
                {/* Código compartido */}
                <div className="p-4 rounded-2xl bg-blush-50/60 border border-blush-200/80 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-blush-400">
                      Tu código de reserva
                    </p>
                    <p className="font-mono text-2xl font-bold text-ink-primary tracking-wider mt-0.5">
                      {confirmedResult.groupCode}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyCode(confirmedResult.groupCode)}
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

                {/* Lista de turnos confirmados (1 o 2) */}
                <div className="space-y-3">
                  {confirmedResult.bookings.map((b, idx) => (
                    <div
                      key={b.id}
                      className="p-4 rounded-2xl bg-beige-50/80 border border-beige-100 space-y-2.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          {confirmedResult.bookings.length > 1 ? (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-beige-200 text-ink-secondary">
                              {idx + 1}° Turno
                            </span>
                          ) : null}
                          <CategoryBadge category={b.serviceCategory} />
                        </div>
                        <span className="font-mono text-[11px] text-ink-muted">
                          {b.bookingCode}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink-primary">
                          {b.serviceName}
                        </span>
                        <span className="font-serif font-semibold text-ink-primary tabular-nums">
                          {formatARS(b.price)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                        <span className="capitalize">
                          {formatReadableDate(b.date)}
                        </span>
                        <span className="font-semibold text-ink-primary tabular-nums">
                          {b.time} – {formatEndTime(b.time, b.duration)} hs (
                          {b.duration} min)
                        </span>
                      </div>

                      <p className="text-xs text-ink-muted flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-blush-300" />
                        <span>{b.professional}</span>
                      </p>
                    </div>
                  ))}

                  {confirmedResult.bookings.length > 1 ? (
                    <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white border border-beige-200">
                      <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                        Total estimado (ambos servicios)
                      </span>
                      <span className="font-serif text-lg font-semibold text-ink-primary tabular-nums">
                        {formatARS(
                          confirmedResult.bookings.reduce(
                            (sum, b) => sum + b.price,
                            0
                          )
                        )}
                      </span>
                    </div>
                  ) : null}
                </div>

                <a
                  href={BRAND.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3.5 rounded-2xl bg-beige-50/70 hover:bg-blush-50/40 border border-beige-200/80 hover:border-blush-200 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-white border border-beige-200 text-blush-400 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Dirección del salón
                      </p>
                      <p className="text-xs font-semibold text-ink-primary truncate">
                        {BRAND.address}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blush-400 shrink-0">
                    <span>Cómo llegar</span>
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </a>

                <p className="text-xs text-ink-secondary text-center leading-relaxed">
                  Guardá tu código <strong>{confirmedResult.groupCode}</strong>.
                  Con este código y tu WhatsApp podés consultar o cancelar{' '}
                  {confirmedResult.bookings.length > 1
                    ? 'cualquiera de tus turnos'
                    : 'tu turno'}{' '}
                  desde <strong>Gestionar mi turno</strong>.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setFoundBookings(confirmedResult.bookings);
                      setActiveTab('manage');
                    }}
                    className="flex-1"
                  >
                    Gestionar{' '}
                    {confirmedResult.bookings.length > 1
                      ? 'estos turnos'
                      : 'este turno'}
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
              {/* Paso 1: Rubro (Manicura, Peluquería o Ambas) y Servicio(s) */}
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-beige-100 shadow-soft space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-full bg-blush-50 border border-blush-200 text-blush-400 font-serif font-bold text-sm flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink-primary">
                        {isCombo
                          ? 'Elegí tus servicios (Uñas + Cabello)'
                          : 'Elegí el servicio'}
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        Podés reservar solo Manicura, solo Peluquería o combinar
                        ambas en el mismo día
                      </p>
                    </div>
                  </div>

                  {/* Selector de rubro: Manicura | Peluquería | Ambas */}
                  <div className="inline-flex flex-wrap bg-beige-50 p-1 rounded-2xl border border-beige-200/70 self-start">
                    {(
                      [
                        { value: 'Manicura', label: 'Manicura', Icon: Sparkles },
                        {
                          value: 'Peluquería',
                          label: 'Peluquería',
                          Icon: Scissors,
                        },
                        { value: 'Ambas', label: 'Ambas', Icon: Layers },
                      ] as const
                    ).map(({ value, label, Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => handleSelectMode(value)}
                        className={cn(
                          'px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5',
                          bookingMode === value
                            ? 'bg-blush-300 text-white shadow-xs'
                            : 'text-ink-secondary hover:text-ink-primary'
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {bookingMode === 'Manicura' ? (
                  manicuraServices.length === 0 ? (
                    <p className="text-sm text-ink-secondary py-6 text-center">
                      No hay servicios disponibles en Manicura en este momento.
                    </p>
                  ) : (
                    renderServiceGrid(
                      manicuraServices,
                      activeManicuraService?.id,
                      setManicuraServiceId
                    )
                  )
                ) : bookingMode === 'Peluquería' ? (
                  peluqueriaServices.length === 0 ? (
                    <p className="text-sm text-ink-secondary py-6 text-center">
                      No hay servicios disponibles en Peluquería en este
                      momento.
                    </p>
                  ) : (
                    renderServiceGrid(
                      peluqueriaServices,
                      activePeluqueriaService?.id,
                      setPeluqueriaServiceId
                    )
                  )
                ) : (
                  /* Modo Ambas: elige 1 servicio de Manicura + 1 de Peluquería */
                  <div className="space-y-6">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                          <CategoryBadge category="Manicura" />
                          <span>Elegí tu servicio de uñas</span>
                        </span>
                        {activeManicuraService ? (
                          <span className="text-xs font-semibold text-blush-400">
                            {activeManicuraService.name} (
                            {activeManicuraService.duration} min)
                          </span>
                        ) : null}
                      </div>
                      {manicuraServices.length === 0 ? (
                        <p className="text-xs text-ink-secondary py-3">
                          Todavía no hay servicios de Manicura cargados.
                        </p>
                      ) : (
                        renderServiceGrid(
                          manicuraServices,
                          activeManicuraService?.id,
                          setManicuraServiceId
                        )
                      )}
                    </div>

                    <div className="pt-4 border-t border-beige-100 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                          <CategoryBadge category="Peluquería" />
                          <span>Elegí tu servicio de cabello</span>
                        </span>
                        {activePeluqueriaService ? (
                          <span className="text-xs font-semibold text-ink-primary">
                            {activePeluqueriaService.name} (
                            {activePeluqueriaService.duration} min)
                          </span>
                        ) : null}
                      </div>
                      {peluqueriaServices.length === 0 ? (
                        <p className="text-xs text-ink-secondary py-3">
                          Todavía no hay servicios de Peluquería cargados.
                        </p>
                      ) : (
                        renderServiceGrid(
                          peluqueriaServices,
                          activePeluqueriaService?.id,
                          setPeluqueriaServiceId
                        )
                      )}
                    </div>

                    {activeManicuraService && activePeluqueriaService ? (
                      <div className="p-3.5 rounded-2xl bg-blush-50/50 border border-blush-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-ink-secondary">
                          Combo seleccionado:{' '}
                          <strong className="text-ink-primary">
                            {activeManicuraService.name}
                          </strong>{' '}
                          +{' '}
                          <strong className="text-ink-primary">
                            {activePeluqueriaService.name}
                          </strong>
                        </span>
                        <span className="font-serif font-semibold text-sm text-ink-primary tabular-nums">
                          Total estimado:{' '}
                          {formatARS(
                            activeManicuraService.price +
                              activePeluqueriaService.price
                          )}
                        </span>
                      </div>
                    ) : null}
                  </div>
                )}
              </section>

              {/* Paso 2: Profesional(es), Día y Horario(s) */}
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-beige-100 shadow-soft space-y-5">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-blush-50 border border-blush-200 text-blush-400 font-serif font-bold text-sm flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div>
                    <h2 className="font-serif text-lg sm:text-xl font-semibold text-ink-primary">
                      {isCombo
                        ? 'Elegí día y horarios combinados'
                        : 'Elegí día y horario'}
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      {isCombo
                        ? 'Elegí primero el horario de uñas y luego te mostramos los horarios de cabello sin superposición (por ej. a continuación)'
                        : `Horarios disponibles en tiempo real para ${
                            (bookingMode === 'Manicura'
                              ? activeManicuraService?.name
                              : activePeluqueriaService?.name) ?? bookingMode
                          }`}
                    </p>
                  </div>
                </div>

                {/* Profesionales */}
                <div className="flex flex-wrap items-center gap-4">
                  {(bookingMode === 'Manicura' || isCombo) &&
                  manicuraStaff.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-secondary">
                        {isCombo ? 'Manicura:' : 'Profesional:'}
                      </span>
                      {manicuraStaff.map((prof) => {
                        const active = activeManicuraProf === prof.displayName;
                        return (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setManicuraProf(prof.displayName);
                              setManicuraTime('');
                            }}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold border transition-colors',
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
                  ) : null}

                  {(bookingMode === 'Peluquería' || isCombo) &&
                  peluqueriaStaff.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-secondary">
                        {isCombo ? 'Peluquería:' : 'Profesional:'}
                      </span>
                      {peluqueriaStaff.map((prof) => {
                        const active =
                          activePeluqueriaProf === prof.displayName;
                        return (
                          <button
                            key={prof.id}
                            type="button"
                            onClick={() => {
                              setPeluqueriaProf(prof.displayName);
                              setPeluqueriaTime('');
                            }}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold border transition-colors',
                              active
                                ? 'bg-beige-100 border-beige-300 text-ink-primary'
                                : 'bg-beige-50 border-beige-200 text-ink-secondary hover:text-ink-primary'
                            )}
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{prof.displayName}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* Calendario de días */}
                  <div className="md:col-span-5 p-4 rounded-2xl bg-beige-50/50 border border-beige-100 space-y-3">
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
                              setManicuraTime('');
                              setPeluqueriaTime('');
                            }}
                            title={
                              status === 'available'
                                ? `${formatDateAR(cell.iso)} — Disponible`
                                : status === 'full'
                                  ? `${formatDateAR(cell.iso)} — Sin cupos`
                                  : status === 'blocked'
                                    ? `${formatDateAR(cell.iso)} — ${info?.blockReason || 'No disponible'}`
                                    : status === 'closed'
                                      ? `${formatDateAR(cell.iso)} — Cerrado`
                                      : formatDateAR(cell.iso)
                            }
                            className={cn(
                              'h-11 rounded-xl border flex flex-col items-center justify-center text-xs font-semibold transition-all tabular-nums',
                              !cell.inCurrentMonth &&
                                'opacity-25 border-transparent',
                              cell.inCurrentMonth &&
                                status === 'available' &&
                                'bg-white border-emerald-200/80 text-ink-primary hover:border-blush-300 hover:bg-blush-50/40',
                              cell.inCurrentMonth &&
                                status === 'full' &&
                                'bg-rose-50 border-rose-200 text-rose-500 cursor-not-allowed',
                              cell.inCurrentMonth &&
                                status === 'blocked' &&
                                'bg-slate-100/90 border-slate-200 text-slate-400 cursor-not-allowed',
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
                            ) : cell.inCurrentMonth && status === 'blocked' ? (
                              <span className="text-[8px] font-bold uppercase leading-none mt-0.5 text-slate-400">
                                Cerr.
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
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        Cerrado / Feriado
                      </span>
                    </div>
                  </div>

                  {/* Horarios disponibles del día */}
                  <div className="md:col-span-7 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                          {isCombo ? 'Horarios del día' : 'Horarios libres'}
                        </p>
                        <p className="text-sm font-semibold text-ink-primary capitalize">
                          {effectiveDate
                            ? formatReadableDate(effectiveDate)
                            : 'Seleccioná un día disponible'}
                        </p>
                      </div>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {effectiveDate
                          ? (() => {
                              const ds = getDayScheduleForDate(
                                effectiveDate,
                                schedule
                              );
                              return ds.enabled
                                ? `${ds.start}–${ds.end} hs`
                                : 'Cerrado';
                            })()
                          : summarizeWeeklySchedule(schedule)}
                      </span>
                    </div>

                    {isCombo ? (
                      daySlots.manicuraTimes.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-beige-50/70 border border-beige-100 text-center space-y-2">
                          <CalendarX2 className="w-7 h-7 text-ink-muted mx-auto" />
                          <p className="text-xs text-ink-secondary">
                            No hay horarios combinables disponibles en este día
                            para ambos servicios. Probá eligiendo otra fecha en
                            verde.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Selector horario Manicura */}
                          <div className="p-4 rounded-2xl bg-blush-50/35 border border-blush-100 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-primary">
                                <CategoryBadge category="Manicura" />
                                <span>{activeManicuraProf}</span>
                              </span>
                              {effectiveManicuraTime && activeManicuraService ? (
                                <span className="text-[11px] font-semibold text-blush-400 tabular-nums">
                                  {effectiveManicuraTime} –{' '}
                                  {formatEndTime(
                                    effectiveManicuraTime,
                                    activeManicuraService.duration
                                  )}{' '}
                                  hs
                                </span>
                              ) : null}
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-1">
                              {daySlots.manicuraTimes.map((timeOption) => {
                                const active =
                                  effectiveManicuraTime === timeOption;
                                return (
                                  <button
                                    key={`m-${timeOption}`}
                                    type="button"
                                    onClick={() => {
                                      setManicuraTime(timeOption);
                                      setPeluqueriaTime('');
                                    }}
                                    className={cn(
                                      'py-2 px-2 rounded-xl text-xs font-semibold border transition-all tabular-nums',
                                      active
                                        ? 'bg-blush-300 border-blush-400 text-white shadow-xs'
                                        : 'bg-white border-beige-200 text-ink-primary hover:border-blush-300'
                                    )}
                                  >
                                    {timeOption}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Selector horario Peluquería (sin superposición con Manicura) */}
                          <div className="p-4 rounded-2xl bg-beige-50/75 border border-beige-200/80 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-primary">
                                <CategoryBadge category="Peluquería" />
                                <span>{activePeluqueriaProf}</span>
                              </span>
                              {effectivePeluqueriaTime &&
                              activePeluqueriaService ? (
                                <span className="text-[11px] font-semibold text-ink-primary tabular-nums">
                                  {effectivePeluqueriaTime} –{' '}
                                  {formatEndTime(
                                    effectivePeluqueriaTime,
                                    activePeluqueriaService.duration
                                  )}{' '}
                                  hs
                                </span>
                              ) : null}
                            </div>

                            {effectiveManicuraTime && activeManicuraService ? (
                              <p className="text-[11px] text-ink-secondary">
                                Horarios libres de cabello que no se superponen
                                con tus uñas ({effectiveManicuraTime}–
                                {formatEndTime(
                                  effectiveManicuraTime,
                                  activeManicuraService.duration
                                )}
                                ).
                              </p>
                            ) : null}

                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
                              {compatiblePeluqueriaTimes.map((timeOption) => {
                                const active =
                                  effectivePeluqueriaTime === timeOption;
                                const isRecommended =
                                  timeOption === recommendedPeluqueriaTime &&
                                  activeManicuraService &&
                                  timeToMinutes(timeOption) >=
                                    timeToMinutes(effectiveManicuraTime) +
                                      activeManicuraService.duration;

                                return (
                                  <button
                                    key={`p-${timeOption}`}
                                    type="button"
                                    onClick={() =>
                                      setPeluqueriaTime(timeOption)
                                    }
                                    className={cn(
                                      'py-2 px-1.5 rounded-xl text-xs font-semibold border transition-all tabular-nums flex flex-col items-center justify-center',
                                      active
                                        ? 'bg-ink-primary border-ink-primary text-beige-50 shadow-xs'
                                        : 'bg-white border-beige-200 text-ink-primary hover:border-blush-300'
                                    )}
                                  >
                                    <span>{timeOption}</span>
                                    {isRecommended ? (
                                      <span
                                        className={cn(
                                          'text-[9px] font-medium leading-none mt-0.5',
                                          active
                                            ? 'text-blush-200'
                                            : 'text-emerald-600'
                                        )}
                                      >
                                        Seguidito
                                      </span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )
                    ) : (
                      /* Selector simple (solo Manicura o solo Peluquería) */
                      (() => {
                        const list =
                          bookingMode === 'Manicura'
                            ? daySlots.manicuraTimes
                            : daySlots.peluqueriaAllTimes;
                        const current =
                          bookingMode === 'Manicura'
                            ? effectiveManicuraTime
                            : effectivePeluqueriaTime;
                        const setter =
                          bookingMode === 'Manicura'
                            ? setManicuraTime
                            : setPeluqueriaTime;

                        return list.length === 0 ? (
                          <div className="p-6 rounded-2xl bg-beige-50/70 border border-beige-100 text-center space-y-2">
                            <CalendarX2 className="w-7 h-7 text-ink-muted mx-auto" />
                            <p className="text-xs text-ink-secondary">
                              No quedan horarios disponibles en este día para
                              este servicio. Probá eligiendo otra fecha en
                              verde.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                            {list.map((timeOption) => {
                              const active = current === timeOption;
                              return (
                                <button
                                  key={timeOption}
                                  type="button"
                                  onClick={() => setter(timeOption)}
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
                        );
                      })()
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
                      {isCombo
                        ? 'Ambos turnos se confirman automáticamente en el mismo paso'
                        : 'Tu turno se confirma automáticamente al finalizar'}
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
                {summaryItems.length > 0 && effectiveDate ? (
                  <div className="p-4 rounded-2xl bg-beige-50/80 border border-beige-200/80 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink-secondary capitalize flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blush-400" />
                        <span>{formatReadableDate(effectiveDate)}</span>
                      </p>
                      <span className="font-serif text-lg font-semibold text-ink-primary tabular-nums">
                        {formatARS(totalEstimatedPrice)}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {summaryItems.map((item) => (
                        <div
                          key={`${item.rubro}-${item.service.id}`}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-beige-100 text-xs"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-ink-primary tabular-nums">
                              {item.time} –{' '}
                              {formatEndTime(item.time, item.service.duration)}
                            </span>
                            <CategoryBadge category={item.rubro} />
                            <span className="font-medium text-ink-primary">
                              {item.service.name}
                            </span>
                            <span className="text-ink-muted">
                              ({item.professional})
                            </span>
                          </div>
                          <span className="font-semibold text-ink-secondary tabular-nums">
                            {formatARS(item.service.price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  disabled={submittingBooking || !canSubmit}
                  className="w-full py-3.5 text-sm"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  <span>
                    {submittingBooking
                      ? 'Confirmando...'
                      : isCombo
                        ? 'Confirmar ambos turnos'
                        : 'Confirmar turno'}
                  </span>
                </Button>
              </section>
            </form>
          )
        ) : (
          /* Pestaña 2: Gestionar mi turno (soporta turno individual y combo) */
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
                  Ingresá tu código de reserva (ej. <code>ANG-7K4M</code>) y el
                  WhatsApp con el que agendaste.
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

            {foundBookings.length > 0 ? (
              <div className="space-y-4 view-fade-in">
                {foundBookings.map((booking) => {
                  const canCancel =
                    booking.status === 'Confirmado' ||
                    booking.status === 'En Atención';
                  const isConfirming =
                    confirmingCancelCode === booking.bookingCode;
                  const isCancelling = cancellingCode === booking.bookingCode;

                  return (
                    <div
                      key={booking.id}
                      className="bg-white rounded-3xl p-6 sm:p-7 border border-beige-100 shadow-soft space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-mono font-semibold text-ink-muted">
                            {booking.bookingCode}
                          </p>
                          <h3 className="font-serif text-xl font-semibold text-ink-primary mt-0.5">
                            {booking.serviceName}
                          </h3>
                        </div>
                        <StatusBadge status={booking.status} />
                      </div>

                      <div className="p-4 rounded-2xl bg-beige-50/80 border border-beige-100 space-y-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">Clienta</span>
                          <span className="font-semibold text-ink-primary">
                            {booking.clientName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">Rubro</span>
                          <CategoryBadge category={booking.serviceCategory} />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">Profesional</span>
                          <span className="font-semibold text-ink-primary">
                            {booking.professional}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">Fecha</span>
                          <span className="font-semibold text-ink-primary capitalize text-right">
                            {formatReadableDate(booking.date)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">Horario</span>
                          <span className="font-semibold text-ink-primary tabular-nums">
                            {booking.time} –{' '}
                            {formatEndTime(booking.time, booking.duration)} hs (
                            {booking.duration} min)
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-ink-secondary">
                            Valor estimado
                          </span>
                          <span className="font-serif font-semibold text-ink-primary tabular-nums">
                            {formatARS(booking.price)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-beige-200/60">
                          <span className="text-ink-secondary">Dirección</span>
                          <a
                            href={BRAND.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-blush-400 hover:underline text-right"
                          >
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>{BRAND.address}</span>
                          </a>
                        </div>
                      </div>

                      {canCancel ? (
                        isConfirming ? (
                          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
                            <p className="text-xs font-medium text-rose-800">
                              ¿Segura que querés cancelar este turno de{' '}
                              <strong>{booking.serviceCategory}</strong>? El
                              horario quedará liberado de inmediato.
                            </p>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={isCancelling}
                                onClick={() => setConfirmingCancelCode(null)}
                                className="flex-1"
                              >
                                Mantener
                              </Button>
                              <Button
                                size="sm"
                                disabled={isCancelling}
                                onClick={() =>
                                  void handleCancelSingleBooking(
                                    booking.bookingCode
                                  )
                                }
                                className="flex-1 bg-rose-600 hover:bg-rose-700 shadow-none"
                              >
                                {isCancelling
                                  ? 'Cancelando...'
                                  : 'Sí, cancelar'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            variant="secondary"
                            onClick={() =>
                              setConfirmingCancelCode(booking.bookingCode)
                            }
                            className="w-full text-rose-600 border-rose-200 hover:bg-rose-50"
                          >
                            <CalendarX2 className="w-4 h-4" />
                            <span>
                              Cancelar turno de {booking.serviceCategory}
                            </span>
                          </Button>
                        )
                      ) : null}
                    </div>
                  );
                })}

                <Button
                  onClick={() => {
                    handleStartNewBooking();
                    setActiveTab('book');
                  }}
                  className="w-full"
                >
                  Reservar un nuevo turno
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </main>

      <footer className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 text-center">
        <a
          href={BRAND.mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/80 hover:bg-white border border-beige-200/70 text-xs text-ink-secondary hover:text-blush-400 transition-colors shadow-xs"
        >
          <MapPin className="w-3.5 h-3.5 text-blush-400 shrink-0" />
          <span className="font-medium">
            {BRAND.name} • {BRAND.address}
          </span>
          <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
        </a>
      </footer>
    </div>
  );
}
