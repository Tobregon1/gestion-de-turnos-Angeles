'use client';

import { AlertCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useStudioStore } from '@/store/studio-store';

export function ConfirmDialog() {
  const confirmModal = useStudioStore((s) => s.confirmModal);
  const closeConfirmModal = useStudioStore((s) => s.closeConfirmModal);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (!confirmModal.onConfirm) return;
    setSubmitting(true);
    try {
      await confirmModal.onConfirm();
      closeConfirmModal();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={confirmModal.open}
      onClose={closeConfirmModal}
      maxWidthClass="max-w-sm"
    >
      <div className="p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-blush-50 text-blush-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="font-serif text-lg font-semibold text-ink-primary">
            {confirmModal.title || '¿Estás segura?'}
          </h3>
          <p className="text-sm text-ink-secondary mt-1 leading-relaxed">
            {confirmModal.message}
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="subtle"
            className="flex-1"
            onClick={closeConfirmModal}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            variant="primary"
            className="flex-1"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? 'Procesando...' : 'Confirmar'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
