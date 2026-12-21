'use client';

import dynamic from 'next/dynamic';
import { useStudioStore } from '@/store/studio-store';

const AppointmentModal = dynamic(
  () =>
    import('@/components/modals/appointment-modal').then(
      (m) => m.AppointmentModal
    ),
  { ssr: false }
);
const CheckoutModal = dynamic(
  () =>
    import('@/components/modals/checkout-modal').then((m) => m.CheckoutModal),
  { ssr: false }
);
const ServiceModal = dynamic(
  () => import('@/components/modals/service-modal').then((m) => m.ServiceModal),
  { ssr: false }
);
const ClientModal = dynamic(
  () => import('@/components/modals/client-modal').then((m) => m.ClientModal),
  { ssr: false }
);
const TransactionModal = dynamic(
  () =>
    import('@/components/modals/transaction-modal').then(
      (m) => m.TransactionModal
    ),
  { ssr: false }
);
const UserModal = dynamic(
  () => import('@/components/modals/user-modal').then((m) => m.UserModal),
  { ssr: false }
);
const ShareBookingModal = dynamic(
  () =>
    import('@/components/modals/share-booking-modal').then(
      (m) => m.ShareBookingModal
    ),
  { ssr: false }
);
const ConfirmDialog = dynamic(
  () => import('@/components/ui/confirm-dialog').then((m) => m.ConfirmDialog),
  { ssr: false }
);

/**
 * Carga cada modal bajo demanda únicamente cuando se abre.
 * Evita descargar y parsear los 8 modales en el primer render de la app.
 */
export function StudioModals() {
  const appointmentOpen = useStudioStore((s) => s.appointmentModal.open);
  const checkoutOpen = useStudioStore((s) => s.checkoutModal.open);
  const serviceOpen = useStudioStore((s) => s.serviceModal.open);
  const clientOpen = useStudioStore((s) => s.clientModal.open);
  const transactionOpen = useStudioStore((s) => s.transactionModal.open);
  const userOpen = useStudioStore((s) => s.userModal.open);
  const shareOpen = useStudioStore((s) => s.shareBookingModal.open);
  const confirmOpen = useStudioStore((s) => s.confirmModal.open);

  return (
    <>
      {appointmentOpen ? <AppointmentModal /> : null}
      {checkoutOpen ? <CheckoutModal /> : null}
      {serviceOpen ? <ServiceModal /> : null}
      {clientOpen ? <ClientModal /> : null}
      {transactionOpen ? <TransactionModal /> : null}
      {userOpen ? <UserModal /> : null}
      {shareOpen ? <ShareBookingModal /> : null}
      {confirmOpen ? <ConfirmDialog /> : null}
    </>
  );
}
