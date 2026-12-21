'use client';

import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { normalizePhoneDigits } from '@/lib/availability';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { getAllowedRubros } from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type { PublicBookingMode } from '@/types/studio';

type LinkScope = 'Todos' | PublicBookingMode;

function ShareBookingModalBody({ onClose }: { onClose: () => void }) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const clients = useStudioStore((s) => s.clients);

  const allowedRubros = getAllowedRubros(currentUser);
  const singleRubro = allowedRubros.length === 1 ? allowedRubros[0] : null;
  const scopeOptions: LinkScope[] = singleRubro
    ? [singleRubro]
    : ['Todos', ...allowedRubros, 'Ambas'];

  const [scope, setScope] = useState<LinkScope>(singleRubro ?? 'Todos');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [manualPhone, setManualPhone] = useState('');
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const bookingPath =
    scope === 'Todos'
      ? '/reservar'
      : `/reservar?rubro=${encodeURIComponent(scope)}`;
  const fullUrl = `${origin}${bookingPath}`;

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  );

  const firstName = selectedClient?.name.trim().split(/\s+/)[0] ?? '';
  const rubroText =
    scope === 'Todos'
      ? ''
      : scope === 'Ambas'
        ? ' de Manicura y Peluquería'
        : ` de ${scope}`;
  const whatsappMessage = firstName
    ? `¡Hola ${firstName}! Te compartimos el enlace de ${BRAND.name} para que reserves y gestiones tu próximo turno${rubroText} ✨\n${fullUrl}`
    : `¡Hola! Te compartimos el enlace de ${BRAND.name} para que elijas día y horario para tu próximo turno${rubroText} ✨\n${fullUrl}`;

  const targetPhone = selectedClient ? selectedClient.phone : manualPhone;
  const cleanDigits = normalizePhoneDigits(targetPhone);
  const whatsappUrl = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(whatsappMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast.success('Enlace de reservas copiado');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  return (
    <div className="p-6 space-y-5">
      {/* Selector de enlace por rubro */}
      {scopeOptions.length > 1 ? (
        <div>
          <span className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-2">
            Tipo de enlace
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {scopeOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setScope(opt)}
                className={cn(
                  'py-2 px-3 rounded-2xl text-xs font-semibold border transition-colors',
                  scope === opt
                    ? 'bg-blush-50 border-blush-300 text-blush-400'
                    : 'bg-beige-50/70 border-beige-200 text-ink-secondary hover:text-ink-primary'
                )}
              >
                {opt === 'Todos'
                  ? 'General'
                  : opt === 'Ambas'
                    ? 'Ambas'
                    : opt}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Caja del enlace copiable */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider">
          Enlace público para clientas
        </span>
        <div className="flex items-center gap-2 p-2 pl-3.5 rounded-2xl bg-beige-50 border border-beige-200">
          <span className="text-xs font-mono text-ink-primary truncate flex-1 select-all">
            {fullUrl}
          </span>
          <Button size="sm" onClick={() => void handleCopy()} className="shrink-0">
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </>
            )}
          </Button>
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <p className="text-[11px] text-ink-muted">
            Las reservas entran confirmadas automáticamente en el rubro
            correspondiente.
          </p>
          <a
            href={bookingPath}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-blush-400 hover:underline inline-flex items-center gap-1 shrink-0 ml-2"
          >
            <span>Abrir página</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Enviar directo por WhatsApp */}
      <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-3">
        <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
          <MessageCircle className="w-4 h-4 text-emerald-600" />
          <span>Enviar enlace por WhatsApp</span>
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="share-client"
              className="block text-[11px] font-semibold text-ink-secondary mb-1"
            >
              Elegir clienta (opcional)
            </label>
            <select
              id="share-client"
              value={selectedClientId}
              onChange={(e) => {
                setSelectedClientId(e.target.value);
                if (e.target.value) setManualPhone('');
              }}
              className="w-full px-3 py-2 rounded-xl bg-white border border-beige-200 text-xs text-ink-primary focus:outline-none focus:border-blush-300"
            >
              <option value="">Elegir contacto en WhatsApp...</option>
              {clients.map((cli) => (
                <option key={cli.id} value={cli.id}>
                  {cli.name} ({cli.phone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="share-phone"
              className="block text-[11px] font-semibold text-ink-secondary mb-1"
            >
              O ingresá un número
            </label>
            <input
              id="share-phone"
              type="tel"
              value={manualPhone}
              disabled={Boolean(selectedClientId)}
              onChange={(e) => setManualPhone(e.target.value)}
              placeholder="Ej: 5491154829101"
              className="w-full px-3 py-2 rounded-xl bg-white border border-beige-200 text-xs text-ink-primary focus:outline-none focus:border-blush-300 disabled:opacity-60"
            />
          </div>
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-xs"
        >
          <MessageCircle className="w-4 h-4" />
          <span>
            {selectedClient
              ? `Enviar por WhatsApp a ${selectedClient.name}`
              : cleanDigits
                ? 'Enviar por WhatsApp a este número'
                : 'Abrir WhatsApp con el enlace listo'}
          </span>
        </a>
      </div>

      <div className="flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </div>
  );
}

export function ShareBookingModal() {
  const modal = useStudioStore((s) => s.shareBookingModal);
  const close = useStudioStore((s) => s.closeShareBookingModal);

  return (
    <Modal
      open={modal.open}
      onClose={close}
      maxWidthClass="max-w-lg"
      headerSlot={
        <div className="px-6 py-5 bg-blush-50/70 border-b border-blush-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white text-blush-400 flex items-center justify-center shadow-xs">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-semibold text-ink-primary">
                Link de Autogestión de Turnos
              </h3>
              <p className="text-xs text-ink-secondary">
                Compartilo con tus clientas para que reserven online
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
      {modal.open ? <ShareBookingModalBody onClose={close} /> : null}
    </Modal>
  );
}
