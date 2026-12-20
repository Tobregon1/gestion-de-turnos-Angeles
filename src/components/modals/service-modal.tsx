'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { getAllowedRubros } from '@/lib/permissions';
import { serviceInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { Service, ServiceCategory } from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function ServiceModalForm({
  editing,
  onClose,
}: {
  editing: Service | null;
  onClose: () => void;
}) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const saveService = useStudioStore((s) => s.saveService);

  const allowedRubros = getAllowedRubros(currentUser);
  const defaultCategory: ServiceCategory =
    editing?.category && allowedRubros.includes(editing.category)
      ? editing.category
      : allowedRubros[0] ?? 'Manicura';

  const [name, setName] = useState(editing?.name ?? '');
  const [category, setCategory] = useState<ServiceCategory>(defaultCategory);
  const [price, setPrice] = useState(editing ? String(editing.price) : '');
  const [duration, setDuration] = useState(
    editing ? String(editing.duration) : '60'
  );
  const [desc, setDesc] = useState(editing?.desc ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = serviceInputSchema.safeParse({
      name,
      category,
      price,
      duration,
      desc,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá los campos');
      return;
    }

    setSubmitting(true);
    try {
      await saveService(parsed.data, editing?.id ?? null);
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

      <div>
        <label htmlFor="srv-name" className={LABEL_CLASS}>
          Nombre del Servicio *
        </label>
        <input
          id="srv-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej: Esmaltado Semipermanente"
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label htmlFor="srv-category" className={LABEL_CLASS}>
          Rubro *
        </label>
        <select
          id="srv-category"
          required
          value={category}
          disabled={allowedRubros.length <= 1}
          onChange={(e) => setCategory(e.target.value as ServiceCategory)}
          className={`${INPUT_CLASS} disabled:opacity-80`}
        >
          {allowedRubros.map((rubro) => (
            <option key={rubro} value={rubro}>
              {rubro}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="srv-price" className={LABEL_CLASS}>
            Precio ($ ARS) *
          </label>
          <input
            id="srv-price"
            type="number"
            required
            min={0}
            step={100}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="srv-duration" className={LABEL_CLASS}>
            Duración (min) *
          </label>
          <input
            id="srv-duration"
            type="number"
            required
            min={15}
            step={15}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="srv-desc" className={LABEL_CLASS}>
          Descripción breve
        </label>
        <input
          id="srv-desc"
          type="text"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Ej: Incluye limpieza de cutículas y nivelación"
          className={INPUT_CLASS}
        />
      </div>

      <div className="pt-3 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="px-6">
          {submitting ? 'Guardando...' : 'Guardar'}
        </Button>
      </div>
    </form>
  );
}

export function ServiceModal() {
  const modal = useStudioStore((s) => s.serviceModal);
  const close = useStudioStore((s) => s.closeServiceModal);
  const services = useStudioStore((s) => s.services);

  const editing = modal.editingId
    ? services.find((srv) => srv.id === modal.editingId) ?? null
    : null;

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? 'Editar Servicio' : 'Nuevo Servicio'}
    >
      {modal.open ? (
        <ServiceModalForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onClose={close}
        />
      ) : null}
    </Modal>
  );
}
