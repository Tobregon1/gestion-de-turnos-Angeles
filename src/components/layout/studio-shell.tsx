'use client';

import { Sparkles } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { LoginView } from '@/components/features/login-view';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { AppointmentModal } from '@/components/modals/appointment-modal';
import { CheckoutModal } from '@/components/modals/checkout-modal';
import { ClientModal } from '@/components/modals/client-modal';
import { ServiceModal } from '@/components/modals/service-modal';
import { TransactionModal } from '@/components/modals/transaction-modal';
import { UserModal } from '@/components/modals/user-modal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { BRAND } from '@/lib/brand';
import { useStudioStore } from '@/store/studio-store';
import type {
  StorageMode,
  StudioSnapshot,
  StudioUser,
} from '@/types/studio';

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const initialize = useStudioStore((s) => s.initialize);
  const hydrated = useStudioStore((s) => s.hydrated);
  const currentUser = useStudioStore((s) => s.currentUser);

  useEffect(() => {
    void initialize(storageMode, initialUser, initialData);
  }, [initialize, storageMode, initialUser, initialData]);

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

      {/* Modales globales compartidos */}
      <AppointmentModal />
      <CheckoutModal />
      <ServiceModal />
      <ClientModal />
      <TransactionModal />
      <UserModal />
      <ConfirmDialog />
    </div>
  );
}
