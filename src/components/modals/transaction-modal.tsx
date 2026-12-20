'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { getTodayISO } from '@/lib/formatters';
import { getAllowedTransactionCategories } from '@/lib/permissions';
import { transactionInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type {
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function TransactionModalForm({ onClose }: { onClose: () => void }) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const createTransaction = useStudioStore((s) => s.createTransaction);

  const allowedCategories = getAllowedTransactionCategories(currentUser);

  const [type, setType] = useState<TransactionType>('Ingreso');
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [method, setMethod] = useState<PaymentMethod>('Efectivo');
  const [category, setCategory] = useState<TransactionCategory>(
    allowedCategories[0] ?? 'Otros'
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = transactionInputSchema.safeParse({
      type,
      concept,
      amount,
      date,
      method,
      category,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá los campos');
      return;
    }

    setSubmitting(true);
    try {
      await createTransaction(parsed.data);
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

      <div className="grid grid-cols-2 gap-3">
        <label
          className={`flex items-center justify-center gap-2 p-3 rounded-2xl border cursor-pointer transition-colors ${
            type === 'Ingreso'
              ? 'border-emerald-400 bg-emerald-50/70'
              : 'border-beige-200 hover:border-emerald-300'
          }`}
        >
          <input
            type="radio"
            name="txType"
            value="Ingreso"
            checked={type === 'Ingreso'}
            onChange={() => setType('Ingreso')}
            className="accent-emerald-500"
          />
          <span className="text-sm font-semibold text-emerald-700">
            Ingreso
          </span>
        </label>
        <label
          className={`flex items-center justify-center gap-2 p-3 rounded-2xl border cursor-pointer transition-colors ${
            type === 'Egreso'
              ? 'border-rose-400 bg-rose-50/70'
              : 'border-beige-200 hover:border-rose-300'
          }`}
        >
          <input
            type="radio"
            name="txType"
            value="Egreso"
            checked={type === 'Egreso'}
            onChange={() => setType('Egreso')}
            className="accent-rose-500"
          />
          <span className="text-sm font-semibold text-rose-700">Egreso</span>
        </label>
      </div>

      <div>
        <label htmlFor="tx-concept" className={LABEL_CLASS}>
          Concepto / Descripción *
        </label>
        <input
          id="tx-concept"
          type="text"
          required
          value={concept}
          onChange={(e) => setConcept(e.target.value)}
          placeholder="Ej: Compra de esmaltes semipermanentes / Venta crema"
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="tx-amount" className={LABEL_CLASS}>
            Monto ($ ARS) *
          </label>
          <input
            id="tx-amount"
            type="number"
            required
            min={1}
            step={100}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="tx-date" className={LABEL_CLASS}>
            Fecha *
          </label>
          <input
            id="tx-date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="tx-method" className={LABEL_CLASS}>
            Método de Pago *
          </label>
          <select
            id="tx-method"
            required
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className={INPUT_CLASS}
          >
            <option value="Efectivo">Efectivo</option>
            <option value="Transferencia">Transferencia</option>
            <option value="Tarjeta / Mercado Pago">
              Tarjeta / Mercado Pago
            </option>
          </select>
        </div>

        <div>
          <label htmlFor="tx-category" className={LABEL_CLASS}>
            Rubro / Categoría *
          </label>
          <select
            id="tx-category"
            required
            value={category}
            disabled={allowedCategories.length <= 1}
            onChange={(e) =>
              setCategory(e.target.value as TransactionCategory)
            }
            className={`${INPUT_CLASS} disabled:opacity-80`}
          >
            {allowedCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="pt-3 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="px-6">
          {submitting ? 'Registrando...' : 'Registrar'}
        </Button>
      </div>
    </form>
  );
}

export function TransactionModal() {
  const modal = useStudioStore((s) => s.transactionModal);
  const close = useStudioStore((s) => s.closeTransactionModal);

  return (
    <Modal open={modal.open} onClose={close} title="Nuevo Movimiento">
      {modal.open ? <TransactionModalForm onClose={close} /> : null}
    </Modal>
  );
}
