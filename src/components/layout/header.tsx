'use client';

import { CalendarPlus, Link2, Menu, RefreshCw } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { RoleBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { formatFullDateAR } from '@/lib/formatters';
import { getUserSectionLabel } from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Panel Principal',
  '/agenda': 'Agenda y Turnos',
  '/servicios': 'Servicios y Precios',
  '/clientas': 'Clientas',
  '/finanzas': 'Caja y Finanzas',
  '/usuarios': 'Usuarios y Roles',
};

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const pathname = usePathname();
  const currentUser = useStudioStore((s) => s.currentUser);
  const openAppointmentModal = useStudioStore((s) => s.openAppointmentModal);
  const openShareBookingModal = useStudioStore((s) => s.openShareBookingModal);
  const refreshSnapshot = useStudioStore((s) => s.refreshSnapshot);
  const title = ROUTE_TITLES[pathname] ?? BRAND.name;
  const dateLabel = formatFullDateAR();
  const sectionLabel = getUserSectionLabel(currentUser);

  return (
    <header className="sticky top-0 z-20 bg-beige-50/85 backdrop-blur-md border-b border-beige-100 px-4 sm:px-8 py-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menú"
          className="lg:hidden p-2.5 rounded-xl bg-white border border-beige-100 text-ink-primary shadow-xs transition-colors hover:bg-beige-50 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-ink-primary truncate">
            {title}
          </h2>
          <p
            suppressHydrationWarning
            className="text-xs text-ink-secondary capitalize truncate"
          >
            {dateLabel}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {currentUser ? (
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-white border border-beige-100 shadow-xs">
            <RoleBadge role={currentUser.role} />
            <span className="text-xs font-medium text-ink-secondary">
              {sectionLabel}
            </span>
          </div>
        ) : null}

        <Button
          variant="ghost"
          size="icon"
          title="Actualizar turnos y reservas"
          aria-label="Actualizar datos"
          onClick={() => void refreshSnapshot()}
          className="bg-white border border-beige-100 shadow-xs"
        >
          <RefreshCw className="w-4 h-4" />
        </Button>

        <Button
          variant="secondary"
          onClick={openShareBookingModal}
          className="hidden md:inline-flex px-3.5 py-2.5"
        >
          <Link2 className="w-4 h-4 text-blush-400" />
          <span>Link Reservas</span>
        </Button>

        <Button
          variant="secondary"
          onClick={() => openAppointmentModal()}
          className="hidden sm:inline-flex px-4 py-2.5"
        >
          <CalendarPlus className="w-4 h-4 text-blush-400" />
          <span>Nuevo Turno</span>
        </Button>
      </div>
    </header>
  );
}
