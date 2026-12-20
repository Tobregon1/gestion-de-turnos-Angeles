'use client';

import {
  CalendarHeart,
  Database,
  HardDrive,
  LayoutDashboard,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { useStudioStore } from '@/store/studio-store';

export const NAV_ITEMS = [
  { href: '/', label: 'Panel Principal', Icon: LayoutDashboard },
  { href: '/agenda', label: 'Agenda y Turnos', Icon: CalendarHeart },
  { href: '/servicios', label: 'Servicios y Precios', Icon: Scissors },
  { href: '/clientas', label: 'Clientas', Icon: Users },
  { href: '/finanzas', label: 'Caja y Finanzas', Icon: Wallet },
] as const;

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const storageMode = useStudioStore((s) => s.storageMode);
  const openAppointmentModal = useStudioStore((s) => s.openAppointmentModal);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);
  const resetDemoData = useStudioStore((s) => s.resetDemoData);

  const handleResetDemo = () => {
    onCloseMobile();
    openConfirmModal(
      'Restaurar datos de ejemplo',
      'Se reiniciarán todos los turnos, clientas, servicios y movimientos de caja a los valores iniciales de demostración.',
      resetDemoData
    );
  };

  return (
    <>
      {mobileOpen ? (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 bg-ink-primary/30 backdrop-blur-[2px] z-30 lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-40 h-screen w-72 bg-white border-r border-beige-100 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] shadow-soft lg:shadow-none shrink-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div>
          <div className="px-6 py-7 flex items-center justify-between border-b border-beige-100/80">
            <Link
              href="/"
              onClick={onCloseMobile}
              className="flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blush-50 to-blush-100 border border-blush-200/60 flex items-center justify-center text-blush-400 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-serif text-xl font-semibold tracking-tight text-ink-primary leading-none">
                  {BRAND.name}
                </h1>
                <p className="text-[11px] uppercase tracking-widest text-ink-secondary mt-1">
                  {BRAND.subtitle}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Cerrar menú"
              className="lg:hidden p-2 rounded-xl text-ink-secondary hover:bg-beige-50 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 pt-5 pb-2">
            <Button
              onClick={() => {
                onCloseMobile();
                openAppointmentModal();
              }}
              className="w-full py-3"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Turno</span>
            </Button>
          </div>

          <nav aria-label="Navegación principal" className="px-4 py-3 space-y-1.5">
            {NAV_ITEMS.map(({ href, label, Icon }) => {
              const isActive =
                href === '/' ? pathname === '/' : pathname.startsWith(href);

              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onCloseMobile}
                  className={cn(
                    'w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm transition-colors',
                    isActive
                      ? 'font-semibold bg-blush-50 text-ink-primary'
                      : 'font-medium text-ink-secondary hover:bg-beige-50 hover:text-ink-primary'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4 h-4',
                      isActive ? 'text-blush-400' : 'text-ink-secondary'
                    )}
                  />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-beige-100/80 space-y-3">
          <div className="bg-beige-50 rounded-2xl p-3.5 border border-beige-100 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-blush-100 text-blush-400 flex items-center justify-center font-serif font-semibold text-sm shrink-0">
                {BRAND.monogram}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-primary truncate">
                  {BRAND.branchLabel}
                </p>
                <p className="text-[11px] text-ink-secondary truncate">
                  {BRAND.currencyLabel}
                </p>
              </div>
            </div>

            <div
              title={
                storageMode === 'postgres'
                  ? 'Conectado a PostgreSQL / Supabase vía Drizzle ORM'
                  : 'Persistiendo en LocalStorage. Configurá DATABASE_URL en .env.local para conectar PostgreSQL / Supabase.'
              }
              className={cn(
                'flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] font-medium border',
                storageMode === 'postgres'
                  ? 'bg-emerald-50/80 border-emerald-200/70 text-emerald-700'
                  : 'bg-white border-beige-200/80 text-ink-secondary'
              )}
            >
              {storageMode === 'postgres' ? (
                <>
                  <Database className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">PostgreSQL conectado</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 shrink-0 text-blush-400" />
                  <span className="truncate">Modo Local (DB lista)</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full py-2 px-3 rounded-xl text-xs text-ink-muted hover:text-ink-primary hover:bg-beige-50 flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar datos de ejemplo</span>
          </button>
        </div>
      </aside>
    </>
  );
}
