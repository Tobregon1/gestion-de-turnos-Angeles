'use client';

import { AlertTriangle, Check, Coins, UserPlus, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  findAppointmentConflicts,
  isAppointmentActiveStatus,
  validateSlotAgainstSchedule,
} from '@/lib/availability';
import { formatARS, getTodayISO } from '@/lib/formatters';
import {
  canAccessService,
  getRoleRubros,
  getStaffOptionsForRubro,
} from '@/lib/permissions';
import { appointmentInputSchema, clientInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type {
  Appointment,
  AppointmentStatus,
  PaymentMethod,
} from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const INLINE_INPUT_CLASS =
  'w-full px-3.5 py-2 rounded-xl bg-white border border-beige-200 text-xs text-ink-primary focus:outline-none focus:border-blush-300 transition-colors';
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
  const schedule = useStudioStore((s) => s.schedule);
  const blockedDates = useStudioStore((s) => s.blockedDates);
  const professionalsFallback = useStudioStore((s) => s.professionals);
  const saveAppointment = useStudioStore((s) => s.saveAppointment);
  const createClientInline = useStudioStore((s) => s.createClientInline);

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
  // Si todavía no hay clientas cargadas, abre directo el alta rápida de clienta
  const [creatingClient, setCreatingClient] = useState(
    !editing && clients.length === 0
  );
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientInstagram, setNewClientInstagram] = useState('');
  const [newClientNotes, setNewClientNotes] = useState('');
  const [savingClientInline, setSavingClientInline] = useState(false);

  const [serviceId, setServiceId] = useState(
    editing?.serviceId || initialService?.id || ''
  );
  const [price, setPrice] = useState(
    String(editing?.price ?? initialService?.price ?? 0)
  );
  const [deposit, setDeposit] = useState(String(editing?.deposit ?? 0));
  const [depositMethod, setDepositMethod] = useState<PaymentMethod>(
    editing?.depositMethod ?? 'Transferencia'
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
    if (!date || !time || !professional || !isAppointmentActiveStatus(status)) {
      return [];
    }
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

  const scheduleWarning = useMemo(() => {
    if (!date || !time || !professional || !isAppointmentActiveStatus(status)) {
      return null;
    }
    const check = validateSlotAgainstSchedule({
      dateISO: date,
      time,
      duration: Number(duration) || 60,
      professional,
      schedule,
      blockedDates,
    });
    return check.ok ? null : check.reason;
  }, [date, time, duration, professional, status, schedule, blockedDates]);

  const numericPrice = Math.max(0, Number(price) || 0);
  const numericDeposit = Math.max(0, Number(deposit) || 0);
  const remainingBalance = Math.max(0, numericPrice - numericDeposit);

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

  const handleQuickCreateClient = async () => {
    setFormError(null);
    const parsedClient = clientInputSchema.safeParse({
      name: newClientName,
      phone: newClientPhone,
      instagram: newClientInstagram,
      notes: newClientNotes,
    });

    if (!parsedClient.success) {
      setFormError(
        parsedClient.error.issues[0]?.message ??
          'Revisá los datos de la nueva clienta'
      );
      return;
    }

    setSavingClientInline(true);
    try {
      const created = await createClientInline(parsedClient.data);
      if (created) {
        setClientId(created.id);
        setCreatingClient(false);
        setNewClientName('');
        setNewClientPhone('');
        setNewClientInstagram('');
        setNewClientNotes('');
      }
    } finally {
      setSavingClientInline(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    let resolvedClientId = clientId;

    // Si está cargando una nueva clienta, la valida y la crea automáticamente antes de guardar el turno
    if (creatingClient) {
      const parsedClient = clientInputSchema.safeParse({
        name: newClientName,
        phone: newClientPhone,
        instagram: newClientInstagram,
        notes: newClientNotes,
      });

      if (!parsedClient.success) {
        setFormError(
          parsedClient.error.issues[0]?.message ??
            'Completá el nombre y teléfono de la nueva clienta'
        );
        return;
      }

      // Valida el resto de los campos del turno antes de crear la clienta para evitar crear clientas huérfanas si falta un dato del turno
      const precheckApt = appointmentInputSchema.safeParse({
        clientId: 'pending_new_client',
        serviceId,
        price,
        deposit: numericDeposit,
        depositMethod: numericDeposit > 0 ? depositMethod : null,
        duration,
        date,
        time,
        professional,
        status,
        notes,
      });

      if (!precheckApt.success) {
        setFormError(
          precheckApt.error.issues[0]?.message ?? 'Revisá los campos del turno'
        );
        return;
      }

      setSubmitting(true);
      try {
        const createdClient = await createClientInline(parsedClient.data);
        if (!createdClient) {
          return;
        }
        resolvedClientId = createdClient.id;
        setClientId(createdClient.id);
        setCreatingClient(false);

        await saveAppointment(
          { ...precheckApt.data, clientId: resolvedClientId },
          editing?.id ?? null
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = appointmentInputSchema.safeParse({
      clientId: resolvedClientId,
      serviceId,
      price,
      deposit: numericDeposit,
      depositMethod: numericDeposit > 0 ? depositMethod : null,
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

  const noServices = allowedServices.length === 0;

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {noServices ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Para agendar un turno necesitás tener al menos un servicio cargado en
          tu rubro (desde <strong>Servicios y Precios</strong>).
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

      {scheduleWarning ? (
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Aviso de horario / día bloqueado</p>
            <p className="text-slate-600 mt-0.5">
              {scheduleWarning} Igual podés guardarlo como excepción interna.
            </p>
          </div>
        </div>
      ) : null}

      {/* Selección o alta rápida de Clienta */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label
            htmlFor={creatingClient ? 'apt-new-client-name' : 'apt-client'}
            className="text-xs font-semibold text-ink-secondary uppercase tracking-wider"
          >
            Clienta *
          </label>
          {creatingClient ? (
            clients.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCreatingClient(false);
                  setFormError(null);
                  if (!clientId && clients[0]) setClientId(clients[0].id);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary hover:text-ink-primary transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Elegir de la lista</span>
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={() => {
                setCreatingClient(true);
                setFormError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blush-400 hover:underline"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Nueva clienta</span>
            </button>
          )}
        </div>

        {creatingClient ? (
          <div className="p-4 rounded-2xl bg-blush-50/40 border border-blush-200/80 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blush-400">
                Registrar nueva clienta
              </p>
              <button
                type="button"
                disabled={savingClientInline || submitting}
                onClick={() => void handleQuickCreateClient()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-blush-200 text-[11px] font-semibold text-blush-400 hover:bg-blush-50 transition-colors disabled:opacity-50"
              >
                <Check className="w-3 h-3" />
                <span>
                  {savingClientInline ? 'Guardando...' : 'Guardar ahora'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="apt-new-client-name"
                  className="block text-[11px] font-medium text-ink-secondary mb-1"
                >
                  Nombre y apellido *
                </label>
                <input
                  id="apt-new-client-name"
                  type="text"
                  required={creatingClient}
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Ej: Martina Gómez"
                  className={INLINE_INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="apt-new-client-phone"
                  className="block text-[11px] font-medium text-ink-secondary mb-1"
                >
                  WhatsApp / Teléfono *
                </label>
                <input
                  id="apt-new-client-phone"
                  type="tel"
                  required={creatingClient}
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  placeholder="Ej: 11 5482-9101"
                  className={INLINE_INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="apt-new-client-ig"
                  className="block text-[11px] font-medium text-ink-secondary mb-1"
                >
                  Instagram (opcional)
                </label>
                <input
                  id="apt-new-client-ig"
                  type="text"
                  value={newClientInstagram}
                  onChange={(e) => setNewClientInstagram(e.target.value)}
                  placeholder="@usuario"
                  className={INLINE_INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="apt-new-client-notes"
                  className="block text-[11px] font-medium text-ink-secondary mb-1"
                >
                  Notas técnicas (opcional)
                </label>
                <input
                  id="apt-new-client-notes"
                  type="text"
                  value={newClientNotes}
                  onChange={(e) => setNewClientNotes(e.target.value)}
                  placeholder="Alergias, tono, preferencias..."
                  className={INLINE_INPUT_CLASS}
                />
              </div>
            </div>

            <p className="text-[11px] text-ink-muted">
              Se agregará automáticamente a tu lista de Clientas al guardar el
              turno.
            </p>
          </div>
        ) : (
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
                {cli.phone ? ` — ${cli.phone}` : ''}
              </option>
            ))}
          </select>
        )}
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

      {/* Seña previa opcional */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/45 border border-emerald-200/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label
            htmlFor="apt-deposit"
            className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5"
          >
            <Coins className="w-3.5 h-3.5 text-emerald-600" />
            <span>Seña abonada (opcional)</span>
          </label>
          <div className="flex items-center gap-1.5">
            {numericPrice > 0 ? (
              <button
                type="button"
                onClick={() =>
                  setDeposit(String(Math.round(numericPrice / 2 / 100) * 100))
                }
                className="px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
              >
                50% ({formatARS(Math.round(numericPrice / 2 / 100) * 100)})
              </button>
            ) : null}
            {numericDeposit > 0 ? (
              <button
                type="button"
                onClick={() => setDeposit('0')}
                className="px-2 py-0.5 rounded-lg bg-white border border-beige-200 text-[10px] font-medium text-ink-muted hover:text-ink-primary transition-colors"
              >
                Sin seña
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <input
              id="apt-deposit"
              type="number"
              min={0}
              max={numericPrice || undefined}
              step={100}
              value={deposit}
              onChange={(e) => setDeposit(e.target.value)}
              placeholder="0"
              className={INLINE_INPUT_CLASS}
            />
          </div>
          <div>
            <select
              aria-label="Método de pago de la seña"
              disabled={numericDeposit <= 0}
              value={depositMethod}
              onChange={(e) =>
                setDepositMethod(e.target.value as PaymentMethod)
              }
              className={`${INLINE_INPUT_CLASS} disabled:opacity-50`}
            >
              <option value="Transferencia">Seña: Transferencia</option>
              <option value="Tarjeta / Mercado Pago">
                Seña: Tarjeta / Mercado Pago
              </option>
              <option value="Efectivo">Seña: Efectivo</option>
            </select>
          </div>
        </div>

        {numericDeposit > 0 ? (
          <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
            <span className="text-emerald-800/90">
              Se registra en Caja como ingreso de seña.
            </span>
            <span className="font-semibold text-ink-primary tabular-nums shrink-0">
              Saldo restante: {formatARS(remainingBalance)}
            </span>
          </div>
        ) : null}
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
            <option value="No asistió">No asistió</option>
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
          disabled={submitting || savingClientInline || noServices}
          className="px-6"
        >
          {submitting
            ? 'Guardando...'
            : creatingClient
              ? 'Guardar Clienta y Turno'
              : 'Guardar Turno'}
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
