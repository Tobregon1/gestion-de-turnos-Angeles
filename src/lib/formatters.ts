import { BRAND } from '@/lib/brand';

const arsFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

export function formatARS(amount: number): string {
  return arsFormatter.format(amount || 0);
}

export function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getOffsetDateISO(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateAR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function formatFullDateAR(date: Date = new Date()): string {
  return date.toLocaleDateString('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function generateId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function formatWhatsAppPhoneAR(phone: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('01115') && digits.length === 13) {
    return `54911${digits.slice(5)}`;
  }
  if (digits.startsWith('1115') && digits.length === 12) {
    return `54911${digits.slice(4)}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `549${digits.slice(1)}`;
  }
  if (digits.length === 10) {
    return `549${digits}`;
  }
  if (
    digits.startsWith('54') &&
    !digits.startsWith('549') &&
    digits.length === 12
  ) {
    return `549${digits.slice(2)}`;
  }
  return digits;
}

const WEEKDAY_NAMES_LOWER = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

function formatReminderDatePhrase(isoDate: string): string {
  const [y, m, d] = (isoDate || '').split('-').map(Number);
  if (!y || !m || !d) return formatDateAR(isoDate);
  const dateObj = new Date(y, m - 1, d);
  const weekday = WEEKDAY_NAMES_LOWER[dateObj.getDay()] ?? '';
  const ddmm = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;

  const today = getTodayISO();
  const tomorrow = getOffsetDateISO(1);

  if (isoDate === today) {
    return `hoy ${weekday} ${ddmm}`;
  }
  if (isoDate === tomorrow) {
    return `mañana ${weekday} ${ddmm}`;
  }
  return `el ${weekday} ${ddmm}`;
}

export interface AppointmentReminderParams {
  clientName: string;
  phone: string;
  serviceName: string;
  professional: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  bookingCode?: string | null;
  price?: number;
  deposit?: number;
}

export function buildAppointmentReminderMessage(
  params: Omit<AppointmentReminderParams, 'phone'>
): string {
  const firstName = params.clientName.trim().split(/\s+/)[0] || '';
  const greeting = firstName ? `¡Hola ${firstName}!` : '¡Hola!';
  const datePhrase = formatReminderDatePhrase(params.date);
  const deposit = Math.max(0, params.deposit ?? 0);
  const price = Math.max(0, params.price ?? 0);
  const remaining = Math.max(0, price - deposit);

  const lines = [
    `${greeting} Te recordamos tu turno de ${params.serviceName} con ${params.professional} ${datePhrase} a las ${params.time} hs en ${BRAND.name} ✨`,
    `📍 Dirección: ${BRAND.address}`,
  ];
  if (deposit > 0) {
    lines.push(
      remaining > 0
        ? `Seña abonada: ${formatARS(deposit)} · Saldo restante: ${formatARS(remaining)}`
        : `Turno abonado en su totalidad (${formatARS(deposit)})`
    );
  }
  if (params.bookingCode) {
    lines.push(`Código de reserva: ${params.bookingCode}`);
  }
  lines.push('¡Te esperamos! Avisanos cualquier cosa si necesitás reprogramar.');
  return lines.join('\n');
}

export function buildAppointmentWhatsAppUrl(
  params: AppointmentReminderParams
): string {
  const cleanPhone = formatWhatsAppPhoneAR(params.phone);
  const text = encodeURIComponent(buildAppointmentReminderMessage(params));
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

export function buildWhatsAppReminderUrl(name: string, phone: string): string {
  const cleanPhone = formatWhatsAppPhoneAR(phone);
  const firstName = name.trim().split(/\s+/)[0] || '';
  const text = encodeURIComponent(
    `¡Hola ${firstName}! Te escribimos de ${BRAND.name} para recordarte tu próximo turno ✨`
  );
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}
