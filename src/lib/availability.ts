import type {
  Appointment,
  AppointmentStatus,
  BlockedDate,
  BusySlot,
  DaySchedule,
  WeekdayKey,
  WeeklyScheduleConfig,
} from '@/types/studio';

export function isAppointmentActiveStatus(status: AppointmentStatus): boolean {
  return status !== 'Cancelado' && status !== 'No asistió';
}

export type DayAvailabilityStatus =
  | 'available'
  | 'partial'
  | 'full'
  | 'closed'
  | 'blocked';

export type PublicDayStatus =
  | 'available'
  | 'full'
  | 'closed'
  | 'blocked'
  | 'past';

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
  isBlocked: boolean;
  blockReason: string | null;
  status: Exclude<DayAvailabilityStatus, 'closed'>;
}

export interface DayAvailabilitySummary {
  date: string; // YYYY-MM-DD
  status: DayAvailabilityStatus;
  isClosedDay: boolean;
  isBlockedDay: boolean;
  daySchedule: DaySchedule;
  salonBlock: BlockedDate | null;
  dayBlocks: BlockedDate[];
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

export const WEEKDAY_KEYS: WeekdayKey[] = ['1', '2', '3', '4', '5', '6', '0'];

export const WEEKDAY_LABELS: Record<
  WeekdayKey,
  { short: string; full: string }
> = {
  '0': { short: 'Dom', full: 'Domingo' },
  '1': { short: 'Lun', full: 'Lunes' },
  '2': { short: 'Mar', full: 'Martes' },
  '3': { short: 'Mié', full: 'Miércoles' },
  '4': { short: 'Jue', full: 'Jueves' },
  '5': { short: 'Vie', full: 'Viernes' },
  '6': { short: 'Sáb', full: 'Sábado' },
};

export const DEFAULT_WEEKLY_SCHEDULE: WeeklyScheduleConfig = {
  minSlotMinutes: 45,
  days: {
    '0': { enabled: false, start: '09:00', end: '15:00' },
    '1': { enabled: true, start: '09:00', end: '19:00' },
    '2': { enabled: true, start: '09:00', end: '19:00' },
    '3': { enabled: true, start: '09:00', end: '19:00' },
    '4': { enabled: true, start: '09:00', end: '19:00' },
    '5': { enabled: true, start: '09:00', end: '19:00' },
    '6': { enabled: true, start: '09:00', end: '19:00' },
  },
};

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function cloneWeeklySchedule(
  schedule: WeeklyScheduleConfig
): WeeklyScheduleConfig {
  return {
    minSlotMinutes: schedule.minSlotMinutes,
    days: {
      '0': { ...schedule.days['0'] },
      '1': { ...schedule.days['1'] },
      '2': { ...schedule.days['2'] },
      '3': { ...schedule.days['3'] },
      '4': { ...schedule.days['4'] },
      '5': { ...schedule.days['5'] },
      '6': { ...schedule.days['6'] },
    },
  };
}

export function normalizeWeeklySchedule(
  raw?: Partial<WeeklyScheduleConfig> | null
): WeeklyScheduleConfig {
  const base = cloneWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE);
  if (!raw || typeof raw !== 'object') return base;

  const minSlot = Number(raw.minSlotMinutes);
  if (Number.isFinite(minSlot) && minSlot >= 15 && minSlot <= 180) {
    base.minSlotMinutes = Math.round(minSlot);
  }

  const rawDays = raw.days as Record<string, Partial<DaySchedule>> | undefined;
  if (rawDays && typeof rawDays === 'object') {
    for (const key of ['0', '1', '2', '3', '4', '5', '6'] as WeekdayKey[]) {
      const candidate = rawDays[key];
      if (!candidate || typeof candidate !== 'object') continue;
      const start =
        typeof candidate.start === 'string' && HHMM_REGEX.test(candidate.start)
          ? candidate.start
          : base.days[key].start;
      const end =
        typeof candidate.end === 'string' && HHMM_REGEX.test(candidate.end)
          ? candidate.end
          : base.days[key].end;
      const validRange = timeToMinutes(end) > timeToMinutes(start);
      base.days[key] = {
        enabled:
          typeof candidate.enabled === 'boolean'
            ? candidate.enabled
            : base.days[key].enabled,
        start: validRange ? start : base.days[key].start,
        end: validRange ? end : base.days[key].end,
      };
    }
  }

  return base;
}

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

export function formatShortDateAR(isoDate: string): string {
  const [y, m, d] = (isoDate || '').split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function getDayOfWeekFromISO(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  if (!y || !m || !d) return 1;
  return new Date(y, m - 1, d).getDay();
}

export function getDayScheduleForDate(
  dateISO: string,
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE
): DaySchedule {
  const key = String(getDayOfWeekFromISO(dateISO)) as WeekdayKey;
  return schedule.days[key] ?? DEFAULT_WEEKLY_SCHEDULE.days[key];
}

export function summarizeWeeklySchedule(
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE
): string {
  const enabledDays = WEEKDAY_KEYS.map((k) => schedule.days[k]).filter(
    (d) => d.enabled
  );
  if (enabledDays.length === 0) return 'Sin días habilitados';

  const first = enabledDays[0];
  const allSame = enabledDays.every(
    (d) => d.start === first.start && d.end === first.end
  );
  if (allSame) {
    return `${first.start}–${first.end}`;
  }

  let earliest = first.start;
  let latest = first.end;
  for (const d of enabledDays) {
    if (d.start < earliest) earliest = d.start;
    if (d.end > latest) latest = d.end;
  }
  return `${earliest}–${latest} (según día)`;
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

export function findSalonBlockForDate(
  dateISO: string,
  blockedDates: BlockedDate[] = []
): BlockedDate | null {
  return (
    blockedDates.find(
      (b) => b.date === dateISO && (!b.professional || b.professional.trim() === '')
    ) ?? null
  );
}

export function findBlockForProfessionalOnDate(
  dateISO: string,
  professional: string,
  blockedDates: BlockedDate[] = []
): BlockedDate | null {
  const salonBlock = findSalonBlockForDate(dateISO, blockedDates);
  if (salonBlock) return salonBlock;

  const target = normalizeName(professional);
  return (
    blockedDates.find(
      (b) =>
        b.date === dateISO &&
        Boolean(b.professional) &&
        normalizeName(b.professional!) === target
    ) ?? null
  );
}

export function getBlocksForDate(
  dateISO: string,
  blockedDates: BlockedDate[] = []
): BlockedDate[] {
  return blockedDates
    .filter((b) => b.date === dateISO)
    .toSorted((a, b) => {
      if (!a.professional && b.professional) return -1;
      if (a.professional && !b.professional) return 1;
      return (a.professional ?? '').localeCompare(b.professional ?? '');
    });
}

export function validateSlotAgainstSchedule(params: {
  dateISO: string;
  time: string;
  duration: number;
  professional: string;
  schedule: WeeklyScheduleConfig;
  blockedDates: BlockedDate[];
}): { ok: true } | { ok: false; reason: string } {
  const { dateISO, time, duration, professional, schedule, blockedDates } =
    params;

  const block = findBlockForProfessionalOnDate(
    dateISO,
    professional,
    blockedDates
  );
  if (block) {
    const formattedDate = formatShortDateAR(dateISO);
    if (!block.professional) {
      return {
        ok: false,
        reason: block.reason
          ? `El salón no atiende el ${formattedDate} (${block.reason}).`
          : `El salón está cerrado el ${formattedDate}.`,
      };
    }
    return {
      ok: false,
      reason: block.reason
        ? `${professional} no atiende el ${formattedDate} (${block.reason}).`
        : `${professional} no tiene disponibilidad el ${formattedDate}.`,
    };
  }

  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  if (!daySchedule.enabled) {
    const weekday =
      WEEKDAY_LABELS[String(getDayOfWeekFromISO(dateISO)) as WeekdayKey]
        ?.full ?? 'ese día';
    return {
      ok: false,
      reason: `El salón permanece cerrado los días ${weekday.toLowerCase()}.`,
    };
  }

  const workStart = timeToMinutes(daySchedule.start);
  const workEnd = timeToMinutes(daySchedule.end);
  const slotStart = timeToMinutes(time);
  const slotEnd = slotStart + Math.max(15, Number(duration) || 60);

  if (slotStart < workStart || slotEnd > workEnd) {
    return {
      ok: false,
      reason: `El horario elegido (${time}) queda fuera del horario de atención de ese día (${daySchedule.start} a ${daySchedule.end} hs).`,
    };
  }

  return { ok: true };
}

export function computeProfessionalDayAvailability(
  dateISO: string,
  professional: string,
  dayAppointments: Appointment[],
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE,
  blockedDates: BlockedDate[] = []
): ProfessionalDayAvailability {
  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  const workStart = timeToMinutes(daySchedule.start);
  const workEnd = Math.max(workStart + 60, timeToMinutes(daySchedule.end));
  const totalMinutes = workEnd - workStart;
  const minSlot = Math.max(15, schedule.minSlotMinutes);

  const normalizedProf = normalizeName(professional);
  const activeApts = dayAppointments.filter(
    (apt) =>
      isAppointmentActiveStatus(apt.status) &&
      normalizeName(apt.professional) === normalizedProf
  );

  const block = findBlockForProfessionalOnDate(
    dateISO,
    professional,
    blockedDates
  );

  if (block) {
    return {
      professional,
      activeAppointments: activeApts.length,
      occupiedMinutes: 0,
      totalMinutes: 0,
      occupancyPct: 0,
      freeWindows: [],
      availableSlots: 0,
      isFull: false,
      isBlocked: true,
      blockReason:
        block.reason ||
        (block.professional ? 'Día libre / franco' : 'Feriado / cerrado'),
      status: 'blocked',
    };
  }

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
    isBlocked: false,
    blockReason: null,
    status,
  };
}

export function computeDayAvailability(
  dateISO: string,
  scopedProfessionals: string[],
  dayAppointments: Appointment[],
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE,
  blockedDates: BlockedDate[] = []
): DayAvailabilitySummary {
  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  const isClosedDay = !daySchedule.enabled;
  const activeDayAppointments = dayAppointments.filter((apt) =>
    isAppointmentActiveStatus(apt.status)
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

  const salonBlock = findSalonBlockForDate(dateISO, blockedDates);
  const profSet = new Set(profList.map(normalizeName));
  const dayBlocks = getBlocksForDate(dateISO, blockedDates).filter(
    (b) =>
      !b.professional ||
      profSet.size === 0 ||
      profSet.has(normalizeName(b.professional))
  );

  const byProfessional = profList.map((prof) =>
    computeProfessionalDayAvailability(
      dateISO,
      prof,
      activeDayAppointments,
      schedule,
      blockedDates
    )
  );

  const openProfessionals = byProfessional.filter((p) => !p.isBlocked);
  const isBlockedDay =
    Boolean(salonBlock) ||
    (byProfessional.length > 0 && openProfessionals.length === 0);

  const totalOccupiedMinutes = openProfessionals.reduce(
    (sum, p) => sum + p.occupiedMinutes,
    0
  );
  const totalCapacityMinutes = openProfessionals.reduce(
    (sum, p) => sum + p.totalMinutes,
    0
  );
  const totalAvailableSlots = openProfessionals.reduce(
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
  if (isBlockedDay) {
    status = 'blocked';
  } else if (isClosedDay && activeDayAppointments.length === 0) {
    status = 'closed';
  } else if (
    openProfessionals.length > 0 &&
    openProfessionals.every((p) => p.isFull)
  ) {
    status = 'full';
  } else if (
    activeDayAppointments.length > 0 ||
    byProfessional.some((p) => p.isBlocked)
  ) {
    status = 'partial';
  } else {
    status = 'available';
  }

  return {
    date: dateISO,
    status,
    isClosedDay,
    isBlockedDay,
    daySchedule,
    salonBlock,
    dayBlocks,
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
    if (!isAppointmentActiveStatus(apt.status)) return false;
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
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE,
  blockedDates: BlockedDate[] = [],
  now: { todayISO: string; nowMinutes: number } | null = null
): string[] {
  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  if (!daySchedule.enabled) {
    return [];
  }

  if (findBlockForProfessionalOnDate(dateISO, professional, blockedDates)) {
    return [];
  }

  if (now && dateISO < now.todayISO) {
    return [];
  }

  const workStart = timeToMinutes(daySchedule.start);
  const workEnd = Math.max(workStart + 60, timeToMinutes(daySchedule.end));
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
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE,
  blockedDates: BlockedDate[] = [],
  now: { todayISO: string; nowMinutes: number } | null = null
): { status: PublicDayStatus; slotsCount: number; blockReason?: string | null } {
  if (now && dateISO < now.todayISO) {
    return { status: 'past', slotsCount: 0 };
  }

  const block = findBlockForProfessionalOnDate(
    dateISO,
    professional,
    blockedDates
  );
  if (block) {
    return {
      status: 'blocked',
      slotsCount: 0,
      blockReason:
        block.reason ||
        (block.professional
          ? `${block.professional} no atiende`
          : 'Feriado / cerrado'),
    };
  }

  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  if (!daySchedule.enabled) {
    return { status: 'closed', slotsCount: 0 };
  }

  const slots = generateBookableStartTimes(
    dateISO,
    professional,
    serviceDuration,
    busySlots,
    schedule,
    blockedDates,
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
  blockReason?: string | null;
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
  schedule: WeeklyScheduleConfig = DEFAULT_WEEKLY_SCHEDULE,
  blockedDates: BlockedDate[] = [],
  now: { todayISO: string; nowMinutes: number } | null = null
): ComboDayAvailability {
  if (now && dateISO < now.todayISO) {
    return { status: 'past', firstTimes: [], secondAllTimes: [], slotsCount: 0 };
  }

  const salonBlock = findSalonBlockForDate(dateISO, blockedDates);
  if (salonBlock) {
    return {
      status: 'blocked',
      firstTimes: [],
      secondAllTimes: [],
      slotsCount: 0,
      blockReason: salonBlock.reason || 'Feriado / cerrado',
    };
  }

  const block1 = findBlockForProfessionalOnDate(
    dateISO,
    first.professional,
    blockedDates
  );
  const block2 = findBlockForProfessionalOnDate(
    dateISO,
    second.professional,
    blockedDates
  );
  if (block1 || block2) {
    const chosen = block1 ?? block2!;
    return {
      status: 'blocked',
      firstTimes: [],
      secondAllTimes: [],
      slotsCount: 0,
      blockReason:
        chosen.reason ||
        (chosen.professional
          ? `${chosen.professional} no atiende`
          : 'Feriado / cerrado'),
    };
  }

  const daySchedule = getDayScheduleForDate(dateISO, schedule);
  if (!daySchedule.enabled) {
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
    schedule,
    blockedDates,
    now
  );
  const secondAllTimes = generateBookableStartTimes(
    dateISO,
    second.professional,
    second.duration,
    busySlots,
    schedule,
    blockedDates,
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
