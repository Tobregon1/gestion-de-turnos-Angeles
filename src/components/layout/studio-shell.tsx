'use client';

import { Sparkles } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { StudioModals } from '@/components/layout/studio-modals';
import { BRAND } from '@/lib/brand';
import { canViewDashboard, getDefaultHomeRoute } from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type {
  StorageMode,
  StudioSnapshot,
  StudioUser,
} from '@/types/studio';

const LoginView = dynamic(
  () =>
    import('@/components/features/login-view').then((m) => m.LoginView),
  { ssr: true }
);

interface StudioShellProps {
  storageMode: StorageMode;
  initialUser: StudioUser | null;
  initialData: StudioSnapshot | null;
  children: ReactNode;
}

export function StudioShell({
  storageMode,
  initialUser,
  initialData,
  children,
}: StudioShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const initialize = useStudioStore((s) => s.initialize);
  const refreshSnapshot = useStudioStore((s) => s.refreshSnapshot);
  const hydrated = useStudioStore((s) => s.hydrated);
  const currentUser = useStudioStore((s) => s.currentUser);

  const shouldRedirectToHome =
    hydrated &&
    Boolean(currentUser) &&
    pathname === '/' &&
    !canViewDashboard(currentUser);

  useEffect(() => {
    if (shouldRedirectToHome && currentUser) {
      router.replace(getDefaultHomeRoute(currentUser));
    }
  }, [shouldRedirectToHome, currentUser, router]);

  useEffect(() => {
    void initialize(storageMode, initialUser, initialData);
  }, [initialize, storageMode, initialUser, initialData]);

  // Refresca datos al volver a la pestaña (máximo cada 45s para evitar refetch excesivo)
  useEffect(() => {
    if (!currentUser) return;
    let lastSync = Date.now();
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastSync < 45_000) return;
      lastSync = now;
      void refreshSnapshot({ silent: true });
    };
    window.addEventListener('focus', handleFocus, { passive: true });
    return () => window.removeEventListener('focus', handleFocus);
  }, [currentUser, refreshSnapshot]);

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-beige-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <div className="w-12 h-12 rounded-2xl bg-blush-50 border border-blush-200/60 flex items-center justify-center text-blush-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <p className="font-serif text-lg font-semibold text-ink-primary">
            {BRAND.name}
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

  if (shouldRedirectToHome) {
    return (
      <div className="min-h-screen bg-beige-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <div className="w-12 h-12 rounded-2xl bg-blush-50 border border-blush-200/60 flex items-center justify-center text-blush-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <p className="font-serif text-lg font-semibold text-ink-primary">
            {BRAND.name}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-beige-50 text-ink-primary overflow-x-hidden">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Modales cargados bajo demanda únicamente al abrirse */}
      <StudioModals />
    </div>
  );
}
