'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Header } from '@/components/layout/header';
import { Sidebar } from '@/components/layout/sidebar';
import { AppointmentModal } from '@/components/modals/appointment-modal';
import { CheckoutModal } from '@/components/modals/checkout-modal';
import { ClientModal } from '@/components/modals/client-modal';
import { ServiceModal } from '@/components/modals/service-modal';
import { TransactionModal } from '@/components/modals/transaction-modal';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useStudioStore } from '@/store/studio-store';
import type { StorageMode, StudioSnapshot } from '@/types/studio';

interface StudioShellProps {
  storageMode: StorageMode;
  initialData: StudioSnapshot | null;
  children: ReactNode;
}

export function StudioShell({
  storageMode,
  initialData,
  children,
}: StudioShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const initialize = useStudioStore((s) => s.initialize);
  const hydrated = useStudioStore((s) => s.hydrated);

  useEffect(() => {
    void initialize(storageMode, initialData);
  }, [initialize, storageMode, initialData]);

  return (
    <div className="min-h-screen flex bg-beige-50 text-ink-primary overflow-x-hidden">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {hydrated ? (
            children
          ) : (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-28 rounded-3xl bg-white/80 border border-beige-100"
                  />
                ))}
              </div>
              <div className="h-80 rounded-3xl bg-white/80 border border-beige-100" />
            </div>
          )}
        </main>
      </div>

      {/* Modales globales compartidos */}
      <AppointmentModal />
      <CheckoutModal />
      <ServiceModal />
      <ClientModal />
      <TransactionModal />
      <ConfirmDialog />
    </div>
  );
}
