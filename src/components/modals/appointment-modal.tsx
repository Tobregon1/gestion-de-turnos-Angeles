'use client';

import { AlertTriangle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { findAppointmentConflicts } from '@/lib/availability';
import { formatARS, getTodayISO } from '@/lib/formatters';
import {
  canAccessService,
  getRoleRubros,
  getStaffOptionsForRubro,
} from '@/lib/permissions';
import { appointmentInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { Appointment, AppointmentStatus } from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function AppointmentModalForm({
  editing,
  defaultDate,
  defaultTime,
  defaultProfessional,
  onClose,
}: {
  editing: Appointment | null;
  defaultDate?: string;
  defaultTime?: string;
  defaultProfessional?: string;
  onClose: () => void;
}) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const clients = useStudioStore((s) => s.clients);
  const allServices = useStudioStore((s) => s.services);
  const appointments = useStudioStore((s) => s.appointments);
  const staff = useStudioStore((s) => s.staff);
  const professionalsFallback = useStudioStore((s) => s.professionals);
  const saveAppointment = useStudioStore((s) => s.saveAppointment);

  const allowedServices = useMemo(
    () => allServices.filter((s) => canAccessService(currentUser, s)),
    [allServices, currentUser]
  );

  // Si viene una profesional preseleccionada desde el calendario, prioriza un servicio de su rubro
  const initialService = (() => {
    if (editing) {
      return (
        allowedServices.find((s) => s.id === editing.serviceId) ??
        allowedServices[0]
      );
    }
    if (defaultProfessional) {
      const targetStaff = staff.find(
        (m) => m.displayName === defaultProfessional
      );
      if (targetStaff) {
        const profRubros = getRoleRubros(targetStaff.role);
        const match = allowedServices.find((s) =>
          profRubros.includes(s.category)
        );
        if (match) return match;
      }
    }
    return allowedServices[0];
  })();

  const getProfessionalChoices = (rubro?: 'Manicura' | 'Peluquería') => {
    const matched = getStaffOptionsForRubro(staff, rubro).map(
      (m) => m.displayName
    );
    const list = matched.length > 0 ? matched : professionalsFallback;
    if (editing?.professional && !list.includes(editing.professional)) {
      return [editing.professional, ...list];
    }
    return list;
  };

  const initialProfChoices = getProfessionalChoices(initialService?.category);

  const [clientId, setClientId] = useState(
    editing?.clientId || clients[0]?.id || ''
  );
  const [serviceId, setServiceId] = useState(
    editing?.serviceId || initialService?.id || ''
  );
  const [price, setPrice] = useState(
    String(editing?.price ?? initialService?.price ?? 0)
  );
  const [duration, setDuration] = useState(
    String(editing?.duration ?? initialService?.duration ?? 60)
  );
  const [date, setDate] = useState(
    editing?.date || defaultDate || getTodayISO()
  );
  const [time, setTime] = useState(editing?.time || defaultTime || '11:00');
  const [professional, setProfessional] = useState(
    editing?.professional ||
      defaultProfessional ||
      (currentUser &&
      initialProfChoices.includes(currentUser.displayName)
        ? currentUser.displayName
        : initialProfChoices[0] || '')
  );
  const [status, setStatus] = useState<AppointmentStatus>(
    editing?.status || 'Confirmado'
  );
  const [notes, setNotes] = useState(editing?.notes || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedService = allowedServices.find((s) => s.id === serviceId);
  const professionalOptions = useMemo(() => {
    const matched = getStaffOptionsForRubro(
      staff,
      selectedService?.category
    ).map((m) => m.displayName);
    const base = matched.length > 0 ? matched : professionalsFallback;
    if (professional && !base.includes(professional)) {
      return [professional, ...base];
    }
    return base;
  }, [staff, selectedService?.category, professionalsFallback, professional]);

  const conflicts = useMemo(() => {
    if (!date || !time || !professional || status === 'Cancelado') return [];
    return findAppointmentConflicts(
      appointments,
      {
        date,
        time,
        duration: Number(duration) || 60,
        professional,
      },
      editing?.id ?? null
    );
  }, [appointments, date, time, duration, professional, status, editing?.id]);

  const handleServiceChange = (nextServiceId: string) => {
    setServiceId(nextServiceId);
    const found = allowedServices.find((s) => s.id === nextServiceId);
    if (found) {
      setPrice(String(found.price));
      setDuration(String(found.duration));
      const nextProfs = getStaffOptionsForRubro(staff, found.category).map(
        (m) => m.displayName
      );
      if (nextProfs.length > 0 && !nextProfs.includes(professional)) {
        setProfessional(nextProfs[0]);
      }
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = appointmentInputSchema.safeParse({
      clientId,
      serviceId,
      price,
      duration,
      date,
      time,
      professional,
      status,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá los campos');
      return;
    }

    setSubmitting(true);
    try {
      await saveAppointment(parsed.data, editing?.id ?? null);
    } finally {
      setSubmitting(false);
    }
  };

  const noClientsOrServices =
    clients.length === 0 || allowedServices.length === 0;

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {noClientsOrServices ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Para agendar un turno necesitás tener al menos una clienta y un
          servicio habilitado en tu rubro.
        </div>
      ) : null}

      {formError ? (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          {formError}
        </div>
      ) : null}

      {conflicts.length > 0 ? (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Superposición de horario detectada para {professional}
            </p>
            <p className="text-amber-800/90 mt-0.5">
              Ya tiene {conflicts.length}{' '}
              {conflicts.length === 1 ? 'turno ocupado' : 'turnos ocupados'} en
              esa franja (ej. {conflicts[0].time}, {conflicts[0].duration} min).
            </p>
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor="apt-client" className={LABEL_CLASS}>
          Clienta *
        </label>
        <select
          id="apt-client"
          required
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className={INPUT_CLASS}
        >
          {clients.map((cli) => (
            <option key={cli.id} value={cli.id}>
              {cli.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="apt-service" className={LABEL_CLASS}>
          Servicio *
        </label>
        <select
          id="apt-service"
          required
          value={serviceId}
          onChange={(e) => handleServiceChange(e.target.value)}
          className={INPUT_CLASS}
        >
          {allowedServices.map((srv) => (
            <option key={srv.id} value={srv.id}>
              [{srv.category}] {srv.name} — {formatARS(srv.price)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="apt-price" className={LABEL_CLASS}>
            Precio ($ ARS)
          </label>
          <input
            id="apt-price"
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
          <label htmlFor="apt-duration" className={LABEL_CLASS}>
            Duración (min)
          </label>
          <input
            id="apt-duration"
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

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="apt-date" className={LABEL_CLASS}>
            Fecha *
          </label>
          <input
            id="apt-date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="apt-time" className={LABEL_CLASS}>
            Horario *
          </label>
          <input
            id="apt-time"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="apt-prof" className={LABEL_CLASS}>
            Profesional *
          </label>
          <select
            id="apt-prof"
            required
            value={professional}
            onChange={(e) => setProfessional(e.target.value)}
            className={INPUT_CLASS}
          >
            {professionalOptions.map((prof) => (
              <option key={prof} value={prof}>
                {prof}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="apt-status" className={LABEL_CLASS}>
            Estado
          </label>
          <select
            id="apt-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
            className={INPUT_CLASS}
          >
            <option value="Confirmado">Confirmado</option>
            <option value="En Atención">En Atención</option>
            <option value="Completado">Completado</option>
            <option value="Cancelado">Cancelado</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="apt-notes" className={LABEL_CLASS}>
          Notas del turno
        </label>
        <textarea
          id="apt-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej: Quiere diseño french en tono milky, traer referencia..."
          className={INPUT_CLASS}
        />
      </div>

      <div className="pt-3 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={submitting || noClientsOrServices}
          className="px-6"
        >
          {submitting ? 'Guardando...' : 'Guardar Turno'}
        </Button>
      </div>
    </form>
  );
}

export function AppointmentModal() {
  const modal = useStudioStore((s) => s.appointmentModal);
  const close = useStudioStore((s) => s.closeAppointmentModal);
  const appointments = useStudioStore((s) => s.appointments);

  const editing = modal.editingId
    ? appointments.find((apt) => apt.id === modal.editingId) ?? null
    : null;

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? 'Editar Turno' : 'Nuevo Turno'}
      subtitle="Completá los detalles de la reserva"
      maxWidthClass="max-w-lg"
    >
      {modal.open ? (
        <AppointmentModalForm
          key={`${editing?.id ?? 'new'}-${modal.defaultDate ?? ''}-${modal.defaultTime ?? ''}-${modal.defaultProfessional ?? ''}`}
          editing={editing}
          defaultDate={modal.defaultDate}
          defaultTime={modal.defaultTime}
          defaultProfessional={modal.defaultProfessional}
          onClose={close}
        />
      ) : null}
    </Modal>
  );
}
