'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { clientInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { Client } from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function ClientModalForm({
  editing,
  onClose,
}: {
  editing: Client | null;
  onClose: () => void;
}) {
  const saveClient = useStudioStore((s) => s.saveClient);

  const [name, setName] = useState(editing?.name ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [instagram, setInstagram] = useState(editing?.instagram ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = clientInputSchema.safeParse({
      name,
      phone,
      instagram,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá los campos');
      return;
    }

    setSubmitting(true);
    try {
      await saveClient(parsed.data, editing?.id ?? null);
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
        <label htmlFor="cli-name" className={LABEL_CLASS}>
          Nombre y Apellido *
        </label>
        <input
          id="cli-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej: Camila Fernández"
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="cli-phone" className={LABEL_CLASS}>
            Teléfono / WhatsApp *
          </label>
          <input
            id="cli-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="54911..."
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="cli-ig" className={LABEL_CLASS}>
            Instagram
          </label>
          <input
            id="cli-ig"
            type="text"
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="@usuario"
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="cli-notes" className={LABEL_CLASS}>
          Notas Técnicas (Fórmulas, alergias, preferencias)
        </label>
        <textarea
          id="cli-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej: Tinte 7.1 + 20 vol. Prefiere uñas almendradas cortas. Alergia a látex."
          className={INPUT_CLASS}
        />
      </div>

      <div className="pt-3 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="px-6">
          {submitting ? 'Guardando...' : 'Guardar Clienta'}
        </Button>
      </div>
    </form>
  );
}

export function ClientModal() {
  const modal = useStudioStore((s) => s.clientModal);
  const close = useStudioStore((s) => s.closeClientModal);
  const clients = useStudioStore((s) => s.clients);

  const editing = modal.editingId
    ? clients.find((cli) => cli.id === modal.editingId) ?? null
    : null;

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? 'Editar Clienta' : 'Nueva Clienta'}
    >
      {modal.open ? (
        <ClientModalForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onClose={close}
        />
      ) : null}
    </Modal>
  );
}
