'use client';

import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerSlot?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  headerSlot,
  maxWidthClass = 'max-w-md',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Diálogo'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-primary/40 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={cn(
          'modal-reveal bg-white rounded-3xl shadow-card border border-beige-100 w-full max-h-[92vh] overflow-y-auto',
          maxWidthClass
        )}
      >
        {headerSlot ? (
          headerSlot
        ) : title ? (
          <div className="px-6 py-5 border-b border-beige-100 flex items-center justify-between sticky top-0 bg-white z-10">
            <div>
              <h3 className="font-serif text-xl font-semibold text-ink-primary">
                {title}
              </h3>
              {subtitle ? (
                <p className="text-xs text-ink-secondary mt-0.5">{subtitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="p-2 rounded-xl text-ink-secondary hover:bg-beige-50 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : null}

        {children}
      </div>
    </div>
  );
}
