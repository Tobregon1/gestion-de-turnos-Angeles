'use client';

import {
  ArrowLeftRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { checkoutInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { Appointment, PaymentMethod } from '@/types/studio';

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  Icon: typeof Banknote;
}> = [
  { value: 'Efectivo', label: 'Efectivo', Icon: Banknote },
  {
    value: 'Transferencia',
    label: 'Transferencia Bancaria',
    Icon: ArrowLeftRight,
  },
  {
    value: 'Tarjeta / Mercado Pago',
    label: 'Tarjeta / Mercado Pago',
    Icon: CreditCard,
  },
];

function CheckoutModalForm({
  appointment,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const clients = useStudioStore((s) => s.clients);
  const services = useStudioStore((s) => s.services);
  const checkoutAppointment = useStudioStore((s) => s.checkoutAppointment);

  const client = clients.find((c) => c.id === appointment.clientId);
  const service = services.find((s) => s.id === appointment.serviceId);

  const [amount, setAmount] = useState(String(appointment.price));
  const [method, setMethod] = useState<PaymentMethod>('Efectivo');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = checkoutInputSchema.safeParse({ amount, method });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Monto inválido');
      return;
    }

    setSubmitting(true);
    try {
      await checkoutAppointment(appointment.id, parsed.data);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {formError ? (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {formError}
        </div>
      ) : null}

      <div className="p-4 rounded-2xl bg-beige-50 border border-beige-100 space-y-1">
        <p className="text-sm font-semibold text-ink-primary">
          {client?.name ?? 'Clienta eliminada'}
        </p>
        <p className="text-xs text-ink-secondary">
          {service?.name ?? 'Servicio'} ({appointment.professional})
        </p>
      </div>

      <div>
        <label
          htmlFor="checkout-amount"
          className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5"
        >
          Monto a cobrar ($ ARS)
        </label>
        <input
          id="checkout-amount"
          type="number"
          required
          min={0}
          step={100}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full px-4 py-3 rounded-2xl bg-beige-50/70 border border-beige-200 text-lg font-semibold text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors"
        />
      </div>

      <div>
        <span className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-2">
          Método de Pago
        </span>
        <div className="grid grid-cols-1 gap-2">
          {PAYMENT_OPTIONS.map(({ value, label, Icon }) => {
            const active = method === value;
            return (
              <label
                key={value}
                className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-colors ${
                  active
                    ? 'border-blush-300 bg-blush-50/50'
                    : 'border-beige-200 hover:border-blush-300'
                }`}
              >
                <input
                  type="radio"
                  name="checkoutMethod"
                  value={value}
                  checked={active}
                  onChange={() => setMethod(value)}
                  className="accent-[#E598B2]"
                />
                <Icon className="w-4 h-4 text-ink-secondary" />
                <span className="text-sm font-medium text-ink-primary">
                  {label}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="pt-2 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="px-6">
          {submitting ? 'Registrando...' : 'Confirmar Cobro'}
        </Button>
      </div>
    </form>
  );
}

export function CheckoutModal() {
  const modal = useStudioStore((s) => s.checkoutModal);
  const close = useStudioStore((s) => s.closeCheckoutModal);
  const appointments = useStudioStore((s) => s.appointments);

  const appointment = modal.appointmentId
    ? appointments.find((apt) => apt.id === modal.appointmentId) ?? null
    : null;

  return (
    <Modal
      open={modal.open && Boolean(appointment)}
      onClose={close}
      maxWidthClass="max-w-md"
      headerSlot={
        <div className="px-6 py-5 bg-blush-50/70 border-b border-blush-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white text-blush-400 flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Completar y Cobrar
              </h3>
              <p className="text-xs text-ink-secondary">
                Se registrará automáticamente en Caja
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar"
            className="p-2 rounded-xl text-ink-secondary hover:bg-white/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      }
    >
      {appointment ? (
        <CheckoutModalForm
          key={appointment.id}
          appointment={appointment}
          onClose={close}
        />
      ) : null}
    </Modal>
  );
}
