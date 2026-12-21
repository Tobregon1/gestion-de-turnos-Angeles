import type { Appointment, BusySlot } from '@/types/studio';

export type DayAvailabilityStatus = 'available' | 'partial' | 'full' | 'closed';
export type PublicDayStatus = 'available' | 'full' | 'closed' | 'past';

export interface WorkingHoursConfig {
  startHour: string; // HH:mm
  endHour: string; // HH:mm
  minSlotMinutes: number; // Duración mínima para considerar un hueco disponible
  workingDays: number[]; // 0 = Dom, 1 = Lun, ..., 6 = Sáb
}

export interface TimeWindow {
  startMinutes: number;
  endMinutes: number;
  start: string;
  end: string;
  minutes: number;
}

export interface ProfessionalDayAvailability {
  professional: string;
  activeAppointments: number;
  occupiedMinutes: number;
  totalMinutes: number;
  occupancyPct: number;
  freeWindows: TimeWindow[];
  availableSlots: number;
  isFull: boolean;
  status: Exclude<DayAvailabilityStatus, 'closed'>;
}

export interface DayAvailabilitySummary {
  date: string; // YYYY-MM-DD
  status: DayAvailabilityStatus;
  isClosedDay: boolean;
  activeAppointments: number;
  totalOccupiedMinutes: number;
  totalCapacityMinutes: number;
  occupancyPct: number;
  totalAvailableSlots: number;
  byProfessional: ProfessionalDayAvailability[];
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

const WORKING_HOURS_STORAGE_KEY = 'angeles_working_hours_v1';

export const DEFAULT_WORKING_HOURS: WorkingHoursConfig = {
  startHour: '09:00',
  endHour: '19:00',
  minSlotMinutes: 45,
  workingDays: [1, 2, 3, 4, 5, 6], // Lunes a Sábado
};

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatDurationCompact(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function toISODate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function getDayOfWeekFromISO(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return 1;
  return new Date(y, m - 1, d).getDay();
}

export function loadWorkingHoursConfig(): WorkingHoursConfig {
  if (typeof window === 'undefined') return DEFAULT_WORKING_HOURS;
  try {
    const raw = window.localStorage.getItem(WORKING_HOURS_STORAGE_KEY);
    if (!raw) return DEFAULT_WORKING_HOURS;
    const parsed = JSON.parse(raw) as Partial<WorkingHoursConfig>;
    const startMin = timeToMinutes(parsed.startHour ?? '');
    const endMin = timeToMinutes(parsed.endHour ?? '');
    if (
      typeof parsed.startHour === 'string' &&
      typeof parsed.endHour === 'string' &&
      endMin > startMin &&
      typeof parsed.minSlotMinutes === 'number' &&
      parsed.minSlotMinutes >= 15 &&
      Array.isArray(parsed.workingDays)
    ) {
      return {
        startHour: parsed.startHour,
        endHour: parsed.endHour,
        minSlotMinutes: parsed.minSlotMinutes,
        workingDays: parsed.workingDays.filter(
          (d): d is number => typeof d === 'number' && d >= 0 && d <= 6
        ),
      };
    }
  } catch {
    // Fallback a configuración por defecto
  }
  return DEFAULT_WORKING_HOURS;
}

export function saveWorkingHoursConfig(config: WorkingHoursConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      WORKING_HOURS_STORAGE_KEY,
      JSON.stringify(config)
    );
  } catch {
    // Ignora errores de cuota en modo privado
  }
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export function computeProfessionalDayAvailability(
  professional: string,
  dayAppointments: Appointment[],
  config: WorkingHoursConfig = DEFAULT_WORKING_HOURS
): ProfessionalDayAvailability {
  const workStart = timeToMinutes(config.startHour);
  const workEnd = Math.max(workStart + 60, timeToMinutes(config.endHour));
  const totalMinutes = workEnd - workStart;
  const minSlot = Math.max(15, config.minSlotMinutes);

  const normalizedProf = normalizeName(professional);
  const activeApts = dayAppointments.filter(
    (apt) =>
      apt.status !== 'Cancelado' &&
      normalizeName(apt.professional) === normalizedProf
  );

  // Construye intervalos ocupados dentro de la jornada laboral
  const rawIntervals: Array<[number, number]> = [];
  for (const apt of activeApts) {
    const start = timeToMinutes(apt.time);
    const end = start + Math.max(15, Number(apt.duration) || 60);
    const clampedStart = Math.max(workStart, start);
    const clampedEnd = Math.min(workEnd, end);
    if (clampedEnd > clampedStart) {
      rawIntervals.push([clampedStart, clampedEnd]);
    }
  }

  rawIntervals.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [start, end] of rawIntervals) {
    const last = merged[merged.length - 1];
    if (!last || start > last[1]) {
      merged.push([start, end]);
    } else if (end > last[1]) {
      last[1] = end;
    }
  }

  let occupiedMinutes = 0;
  for (const [start, end] of merged) {
    occupiedMinutes += end - start;
  }

  // Calcula ventanas libres suficientemente largas para al menos un turno
  const freeWindows: TimeWindow[] = [];
  let cursor = workStart;
  for (const [start, end] of merged) {
    if (start - cursor >= minSlot) {
      freeWindows.push({
        startMinutes: cursor,
        endMinutes: start,
        start: minutesToTime(cursor),
        end: minutesToTime(start),
        minutes: start - cursor,
      });
    }
    cursor = Math.max(cursor, end);
  }
  if (workEnd - cursor >= minSlot) {
    freeWindows.push({
      startMinutes: cursor,
      endMinutes: workEnd,
      start: minutesToTime(cursor),
      end: minutesToTime(workEnd),
      minutes: workEnd - cursor,
    });
  }

  const availableSlots = freeWindows.reduce(
    (sum, win) => sum + Math.floor(win.minutes / minSlot),
    0
  );
  const occupancyPct =
    totalMinutes > 0
      ? Math.min(100, Math.round((occupiedMinutes / totalMinutes) * 100))
      : 0;
  const isFull = freeWindows.length === 0;

  let status: Exclude<DayAvailabilityStatus, 'closed'> = 'available';
  if (isFull) {
    status = 'full';
  } else if (activeApts.length > 0) {
    status = 'partial';
  }

  return {
    professional,
    activeAppointments: activeApts.length,
    occupiedMinutes,
    totalMinutes,
    occupancyPct,
    freeWindows,
    availableSlots,
    isFull,
    status,
  };
}

export function computeDayAvailability(
  dateISO: string,
  scopedProfessionals: string[],
  dayAppointments: Appointment[],
  config: WorkingHoursConfig = DEFAULT_WORKING_HOURS
): DayAvailabilitySummary {
  const dayOfWeek = getDayOfWeekFromISO(dateISO);
  const isClosedDay = !config.workingDays.includes(dayOfWeek);
  const activeDayAppointments = dayAppointments.filter(
    (apt) => apt.status !== 'Cancelado'
  );

  // Asegura que siempre exista al menos un profesional de referencia para el cálculo
  const profList =
    scopedProfessionals.length > 0
      ? scopedProfessionals
      : Array.from(
          new Set(
            activeDayAppointments
              .map((apt) => apt.professional)
              .filter(Boolean)
          )
        );

  const byProfessional = profList.map((prof) =>
    computeProfessionalDayAvailability(prof, activeDayAppointments, config)
  );

  const totalOccupiedMinutes = byProfessional.reduce(
    (sum, p) => sum + p.occupiedMinutes,
    0
  );
  const totalCapacityMinutes = byProfessional.reduce(
    (sum, p) => sum + p.totalMinutes,
    0
  );
  const totalAvailableSlots = byProfessional.reduce(
    (sum, p) => sum + p.availableSlots,
    0
  );
  const occupancyPct =
    totalCapacityMinutes > 0
      ? Math.min(
          100,
          Math.round((totalOccupiedMinutes / totalCapacityMinutes) * 100)
        )
      : 0;

  let status: DayAvailabilityStatus;
  if (isClosedDay && activeDayAppointments.length === 0) {
    status = 'closed';
  } else if (activeDayAppointments.length === 0) {
    status = 'available';
  } else if (byProfessional.length > 0 && byProfessional.every((p) => p.isFull)) {
    status = 'full';
  } else {
    status = 'partial';
  }

  return {
    date: dateISO,
    status,
    isClosedDay,
    activeAppointments: activeDayAppointments.length,
    totalOccupiedMinutes,
    totalCapacityMinutes,
    occupancyPct,
    totalAvailableSlots,
    byProfessional,
  };
}

export function buildCalendarMonthCells(
  year: number,
  monthIndex: number
): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Lunes = 0 ... Domingo = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const prevMonthDays = new Date(year, monthIndex, 0).getDate();

  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;
  const cells: CalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    if (i < startOffset) {
      const day = prevMonthDays - startOffset + i + 1;
      const d = new Date(year, monthIndex - 1, day);
      cells.push({
        iso: toISODate(d.getFullYear(), d.getMonth(), d.getDate()),
        day: d.getDate(),
        inCurrentMonth: false,
      });
    } else if (i < startOffset + daysInMonth) {
      const day = i - startOffset + 1;
      cells.push({
        iso: toISODate(year, monthIndex, day),
        day,
        inCurrentMonth: true,
      });
    } else {
      const day = i - (startOffset + daysInMonth) + 1;
      const d = new Date(year, monthIndex + 1, day);
      cells.push({
        iso: toISODate(d.getFullYear(), d.getMonth(), d.getDate()),
        day: d.getDate(),
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export function findAppointmentConflicts(
  appointments: Appointment[],
  candidate: {
    date: string;
    time: string;
    duration: number;
    professional: string;
  },
  excludeId?: string | null
): Appointment[] {
  const candStart = timeToMinutes(candidate.time);
  const candEnd = candStart + Math.max(15, candidate.duration || 60);
  const normalizedProf = normalizeName(candidate.professional);

  return appointments.filter((apt) => {
    if (excludeId && apt.id === excludeId) return false;
    if (apt.status === 'Cancelado') return false;
    if (apt.date !== candidate.date) return false;
    if (normalizeName(apt.professional) !== normalizedProf) return false;

    const aptStart = timeToMinutes(apt.time);
    const aptEnd = aptStart + Math.max(15, apt.duration || 60);
    return candStart < aptEnd && aptStart < candEnd;
  });
}

export function normalizePhoneDigits(phone: string): string {
  return (phone || '').replace(/\D/g, '');
}

/**
 * Compara dos números de teléfono argentinos tolerando prefijos (+54 9, 0, 15).
 * Exige al menos 8 dígitos finales coincidentes o igualdad exacta si son cortos.
 */
export function phonesMatch(phoneA: string, phoneB: string): boolean {
  const a = normalizePhoneDigits(phoneA);
  const b = normalizePhoneDigits(phoneB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 8 && b.length >= 8) {
    return a.slice(-8) === b.slice(-8);
  }
  return false;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateBookingCode(): string {
  let code = '';
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } else {
    for (let i = 0; i < 4; i++) {
      code +=
        CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  }
  return `ANG-${code}`;
}

/**
 * Genera todos los horarios de inicio válidos (cada 30 min + inicio exacto de cada hueco)
 * donde entra completo un servicio de `serviceDuration` minutos para la profesional indicada.
 */
export function generateBookableStartTimes(
  dateISO: string,
  professional: string,
  serviceDuration: number,
  busySlots: BusySlot[],
  config: WorkingHoursConfig = DEFAULT_WORKING_HOURS,
  now: { todayISO: string; nowMinutes: number } | null = null
): string[] {
  const dayOfWeek = getDayOfWeekFromISO(dateISO);
  if (!config.workingDays.includes(dayOfWeek)) {
    return [];
  }

  if (now && dateISO < now.todayISO) {
    return [];
  }

  const workStart = timeToMinutes(config.startHour);
  const workEnd = Math.max(workStart + 60, timeToMinutes(config.endHour));
  const duration = Math.max(15, Number(serviceDuration) || 60);
  const normalizedProf = normalizeName(professional);

  // Intervalos ocupados ese día para la profesional
  const intervals: Array<[number, number]> = [];
  for (const slot of busySlots) {
    if (slot.date !== dateISO) continue;
    if (normalizeName(slot.professional) !== normalizedProf) continue;
    const start = timeToMinutes(slot.time);
    const end = start + Math.max(15, Number(slot.duration) || 60);
    const clampedStart = Math.max(workStart, start);
    const clampedEnd = Math.min(workEnd, end);
    if (clampedEnd > clampedStart) {
      intervals.push([clampedStart, clampedEnd]);
    }
  }

  intervals.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (!last || start > last[1]) {
      merged.push([start, end]);
    } else if (end > last[1]) {
      last[1] = end;
    }
  }

  // Ventanas libres donde entra completo el servicio
  const freeWindows: Array<[number, number]> = [];
  let cursor = workStart;
  for (const [start, end] of merged) {
    if (start - cursor >= duration) {
      freeWindows.push([cursor, start]);
    }
    cursor = Math.max(cursor, end);
  }
  if (workEnd - cursor >= duration) {
    freeWindows.push([cursor, workEnd]);
  }

  // Margen mínimo si es hoy (15 min desde la hora actual)
  const minAllowedMinuteToday =
    now && dateISO === now.todayISO ? now.nowMinutes + 15 : -1;

  const step = 30;
  const result = new Set<number>();

  for (const [winStart, winEnd] of freeWindows) {
    const latestStart = winEnd - duration;
    if (latestStart < winStart) continue;

    // Incluye el inicio exacto del hueco si no cae en múltiplo de 30 (ej. 11:15)
    if (winStart >= minAllowedMinuteToday) {
      result.add(winStart);
    }

    const firstAligned = Math.ceil(winStart / step) * step;
    for (let t = firstAligned; t <= latestStart; t += step) {
      if (t >= minAllowedMinuteToday) {
        result.add(t);
      }
    }
  }

  return Array.from(result)
    .sort((a, b) => a - b)
    .map(minutesToTime);
}

export function computePublicDayStatus(
  dateISO: string,
  professional: string,
  serviceDuration: number,
  busySlots: BusySlot[],
  config: WorkingHoursConfig = DEFAULT_WORKING_HOURS,
  now: { todayISO: string; nowMinutes: number } | null = null
): { status: PublicDayStatus; slotsCount: number } {
  if (now && dateISO < now.todayISO) {
    return { status: 'past', slotsCount: 0 };
  }

  const dayOfWeek = getDayOfWeekFromISO(dateISO);
  if (!config.workingDays.includes(dayOfWeek)) {
    return { status: 'closed', slotsCount: 0 };
  }

  const slots = generateBookableStartTimes(
    dateISO,
    professional,
    serviceDuration,
    busySlots,
    config,
    now
  );

  return {
    status: slots.length > 0 ? 'available' : 'full',
    slotsCount: slots.length,
  };
}

export function intervalsOverlap(
  startA: string,
  durationA: number,
  startB: string,
  durationB: number
): boolean {
  const a0 = timeToMinutes(startA);
  const a1 = a0 + Math.max(15, Number(durationA) || 60);
  const b0 = timeToMinutes(startB);
  const b1 = b0 + Math.max(15, Number(durationB) || 60);
  return a0 < b1 && b0 < a1;
}

/**
 * Filtra los horarios del segundo servicio para que no se superpongan con el primero.
 */
export function filterNonOverlappingTimes(
  firstTime: string,
  firstDuration: number,
  secondCandidateTimes: string[],
  secondDuration: number
): string[] {
  if (!firstTime) return secondCandidateTimes;
  return secondCandidateTimes.filter(
    (secondTime) =>
      !intervalsOverlap(firstTime, firstDuration, secondTime, secondDuration)
  );
}

/**
 * Recomienda automáticamente el mejor horario para el segundo servicio:
 * prioriza el primer horario disponible inmediatamente al terminar el primero
 * (ej. Uñas 10:00-11:00 -> recomienda Cabello 11:00 o 11:30).
 */
export function pickRecommendedSecondTime(
  firstTime: string,
  firstDuration: number,
  validSecondTimes: string[]
): string {
  if (validSecondTimes.length === 0) return '';
  if (!firstTime) return validSecondTimes[0];

  const firstEnd =
    timeToMinutes(firstTime) + Math.max(15, Number(firstDuration) || 60);
  const afterFirst = validSecondTimes.find(
    (t) => timeToMinutes(t) >= firstEnd
  );
  return afterFirst ?? validSecondTimes[0];
}

export interface ComboDayAvailability {
  status: PublicDayStatus;
  firstTimes: string[];
  secondAllTimes: string[];
  slotsCount: number;
}

/**
 * Calcula disponibilidad combinada (Manicura + Peluquería el mismo día):
 * solo marca el día como disponible si existe al menos un par de horarios
 * (uno de Manicura y otro de Peluquería) que NO se superpongan entre sí.
 */
export function computeComboDayAvailability(
  dateISO: string,
  first: { professional: string; duration: number },
  second: { professional: string; duration: number },
  busySlots: BusySlot[],
  config: WorkingHoursConfig = DEFAULT_WORKING_HOURS,
  now: { todayISO: string; nowMinutes: number } | null = null
): ComboDayAvailability {
  if (now && dateISO < now.todayISO) {
    return { status: 'past', firstTimes: [], secondAllTimes: [], slotsCount: 0 };
  }

  const dayOfWeek = getDayOfWeekFromISO(dateISO);
  if (!config.workingDays.includes(dayOfWeek)) {
    return {
      status: 'closed',
      firstTimes: [],
      secondAllTimes: [],
      slotsCount: 0,
    };
  }

  const rawFirstTimes = generateBookableStartTimes(
    dateISO,
    first.professional,
    first.duration,
    busySlots,
    config,
    now
  );
  const secondAllTimes = generateBookableStartTimes(
    dateISO,
    second.professional,
    second.duration,
    busySlots,
    config,
    now
  );

  if (rawFirstTimes.length === 0 || secondAllTimes.length === 0) {
    return { status: 'full', firstTimes: [], secondAllTimes: [], slotsCount: 0 };
  }

  // Solo ofrece horarios del primer servicio que admitan al menos un horario compatible del segundo
  const compatibleFirstTimes = rawFirstTimes.filter((t1) =>
    secondAllTimes.some(
      (t2) => !intervalsOverlap(t1, first.duration, t2, second.duration)
    )
  );

  return {
    status: compatibleFirstTimes.length > 0 ? 'available' : 'full',
    firstTimes: compatibleFirstTimes,
    secondAllTimes,
    slotsCount: compatibleFirstTimes.length,
  };
}


