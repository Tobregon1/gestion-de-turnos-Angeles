import { Globe, Shield } from 'lucide-react';
import { getUserRoleShortLabel } from '@/lib/permissions';
import type {
  AppointmentStatus,
  ServiceCategory,
  TransactionCategory,
  UserRole,
} from '@/types/studio';

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  Confirmado: 'bg-blush-50 text-blush-400 border-blush-200/70',
  'En Atención': 'bg-amber-50 text-amber-700 border-amber-200/80',
  Completado: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  Cancelado: 'bg-beige-100 text-ink-muted border-beige-200',
};

const ROLE_STYLES: Record<UserRole, string> = {
  admin: 'bg-ink-primary text-beige-50 border-ink-primary',
  manicurista: 'bg-blush-50 text-blush-400 border-blush-200/80',
  peluquera: 'bg-beige-100 text-ink-primary border-beige-200',
  ambos: 'bg-amber-50 text-amber-800 border-amber-200/80',
};

const TX_CATEGORY_STYLES: Record<TransactionCategory, string> = {
  Manicura: 'bg-blush-50 text-blush-400',
  Peluquería: 'bg-beige-100 text-ink-secondary',
  Insumos: 'bg-amber-50 text-amber-700',
  Otros: 'bg-sky-50 text-sky-700',
  Egreso: 'bg-rose-50 text-rose-600',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${STATUS_STYLES[status] ?? STATUS_STYLES.Confirmado}`}
    >
      {status}
    </span>
  );
}

export function CategoryBadge({ category }: { category: ServiceCategory }) {
  return category === 'Manicura' ? (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blush-50 text-blush-400">
      Manicura
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-beige-100 text-ink-secondary">
      Peluquería
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${ROLE_STYLES[role] ?? ROLE_STYLES.manicurista}`}
    >
      {role === 'admin' ? <Shield className="w-3 h-3" /> : null}
      <span>{getUserRoleShortLabel(role)}</span>
    </span>
  );
}

export function TransactionCategoryBadge({
  category,
}: {
  category: TransactionCategory;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium ${TX_CATEGORY_STYLES[category] ?? TX_CATEGORY_STYLES.Otros}`}
    >
      {category}
    </span>
  );
}

export function WebBookingBadge({
  bookingCode,
}: {
  bookingCode?: string | null;
}) {
  return (
    <span
      title={
        bookingCode
          ? `Turno reservado online — Código ${bookingCode}`
          : 'Turno reservado online por la clienta'
      }
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200/80"
    >
      <Globe className="w-3 h-3" />
      <span>Reserva Web</span>
      {bookingCode ? (
        <span className="font-mono text-sky-600/90">• {bookingCode}</span>
      ) : null}
    </span>
  );
}
