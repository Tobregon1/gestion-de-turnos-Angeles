import type { AppointmentStatus, ServiceCategory } from '@/types/studio';

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  Confirmado: 'bg-blush-50 text-blush-400 border-blush-200/70',
  'En Atención': 'bg-amber-50 text-amber-700 border-amber-200/80',
  Completado: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  Cancelado: 'bg-beige-100 text-ink-muted border-beige-200',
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
