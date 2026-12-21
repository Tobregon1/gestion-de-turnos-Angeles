'use client';

import { toast } from 'sonner';
import { create } from 'zustand';
import {
  cloneWeeklySchedule,
  DEFAULT_WEEKLY_SCHEDULE,
  normalizeWeeklySchedule,
} from '@/lib/availability';
import { formatARS } from '@/lib/formatters';
import { canViewFinances } from '@/lib/permissions';
import { getStudioRepository } from '@/lib/repositories/studio-repository';
import { DEFAULT_PROFESSIONALS, DEFAULT_STAFF } from '@/lib/seed-data';
import type {
  AppointmentFormInput,
  BlockedDateFormInput,
  CheckoutFormInput,
  ClientFormInput,
  CreateUserFormInput,
  LoginFormInput,
  ServiceFormInput,
  TransactionFormInput,
  UpdateUserFormInput,
  WeeklyScheduleInput,
} from '@/lib/validators';
import type {
  Appointment,
  AppointmentStatus,
  BlockedDate,
  Client,
  Service,
  StaffMember,
  StorageMode,
  StudioSnapshot,
  StudioUser,
  Transaction,
  WeeklyScheduleConfig,
} from '@/types/studio';

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: (() => Promise<void> | void) | null;
}

function deriveStaffAndProfessionals(users: StudioUser[]): {
  staff: StaffMember[];
  professionals: string[];
} {
  const staff: StaffMember[] = users.map((u) => ({
    id: u.id,
    displayName: u.displayName,
    role: u.role,
    active: u.active,
  }));
  const professionals = staff
    .filter((m) => m.active && m.role !== 'admin')
    .map((m) => m.displayName);
  return { staff, professionals };
}

interface StudioState {
  storageMode: StorageMode;
  hydrated: boolean;
  loading: boolean;
  error: string | null;

  currentUser: StudioUser | null;
  professionals: string[];
  staff: StaffMember[];
  users: StudioUser[];
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];
  schedule: WeeklyScheduleConfig;
  blockedDates: BlockedDate[];

  // Modales compartidos
  appointmentModal: {
    open: boolean;
    editingId: string | null;
    defaultDate?: string;
    defaultTime?: string;
    defaultProfessional?: string;
  };
  checkoutModal: {
    open: boolean;
    appointmentId: string | null;
  };
  serviceModal: {
    open: boolean;
    editingId: string | null;
  };
  clientModal: {
    open: boolean;
    editingId: string | null;
  };
  transactionModal: {
    open: boolean;
  };
  userModal: {
    open: boolean;
    editingId: string | null;
  };
  shareBookingModal: {
    open: boolean;
  };
  confirmModal: ConfirmDialogState;

  // Inicialización y autenticación
  initialize: (
    mode: StorageMode,
    initialUser?: StudioUser | null,
    initialData?: StudioSnapshot | null
  ) => Promise<void>;
  refreshSnapshot: (options?: { silent?: boolean }) => Promise<void>;
  login: (input: LoginFormInput) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;

  // Acciones de dominio
  saveUser: (
    input: CreateUserFormInput | UpdateUserFormInput,
    editingId?: string | null
  ) => Promise<boolean>;
  toggleUserActive: (user: StudioUser) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;

  saveAppointment: (
    input: AppointmentFormInput,
    editingId?: string | null
  ) => Promise<boolean>;
  changeAppointmentStatus: (
    id: string,
    status: AppointmentStatus
  ) => Promise<void>;
  checkoutAppointment: (
    id: string,
    input: CheckoutFormInput
  ) => Promise<boolean>;
  deleteAppointment: (id: string) => Promise<void>;

  saveService: (
    input: ServiceFormInput,
    editingId?: string | null
  ) => Promise<boolean>;
  deleteService: (id: string) => Promise<void>;

  saveClient: (
    input: ClientFormInput,
    editingId?: string | null
  ) => Promise<boolean>;
  createClientInline: (input: ClientFormInput) => Promise<Client | null>;
  deleteClient: (id: string) => Promise<void>;

  createTransaction: (input: TransactionFormInput) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<void>;

  saveSchedule: (input: WeeklyScheduleInput) => Promise<boolean>;
  createBlockedDate: (input: BlockedDateFormInput) => Promise<boolean>;
  deleteBlockedDate: (id: string) => Promise<void>;

  // Control de modales
  openAppointmentModal: (
    editingId?: string | null,
    defaultDate?: string,
    defaultTime?: string,
    defaultProfessional?: string
  ) => void;
  closeAppointmentModal: () => void;
  openCheckoutModal: (appointmentId: string) => void;
  closeCheckoutModal: () => void;
  openServiceModal: (editingId?: string | null) => void;
  closeServiceModal: () => void;
  openClientModal: (editingId?: string | null) => void;
  closeClientModal: () => void;
  openTransactionModal: () => void;
  closeTransactionModal: () => void;
  openUserModal: (editingId?: string | null) => void;
  closeUserModal: () => void;
  openShareBookingModal: () => void;
  closeShareBookingModal: () => void;
  openConfirmModal: (
    title: string,
    message: string,
    onConfirm: () => Promise<void> | void
  ) => void;
  closeConfirmModal: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  storageMode: 'local',
  hydrated: false,
  loading: false,
  error: null,

  currentUser: null,
  professionals: [...DEFAULT_PROFESSIONALS],
  staff: [...DEFAULT_STAFF],
  users: [],
  services: [],
  clients: [],
  appointments: [],
  transactions: [],
  schedule: cloneWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE),
  blockedDates: [],

  appointmentModal: { open: false, editingId: null },
  checkoutModal: { open: false, appointmentId: null },
  serviceModal: { open: false, editingId: null },
  clientModal: { open: false, editingId: null },
  transactionModal: { open: false },
  userModal: { open: false, editingId: null },
  shareBookingModal: { open: false },
  confirmModal: { open: false, title: '', message: '', onConfirm: null },

  initialize: async (mode, initialUser, initialData) => {
    if (get().hydrated && get().storageMode === mode) return;

    if (mode === 'postgres') {
      if (initialUser && initialData) {
        set({
          storageMode: mode,
          currentUser: initialUser,
          professionals: initialData.professionals,
          staff: initialData.staff,
          users: initialData.users ?? [],
          services: initialData.services,
          clients: initialData.clients,
          appointments: initialData.appointments,
          transactions: initialData.transactions,
          schedule: normalizeWeeklySchedule(initialData.schedule),
          blockedDates: initialData.blockedDates ?? [],
          hydrated: true,
          loading: false,
          error: null,
        });
        return;
      }

      if (!initialUser) {
        set({
          storageMode: mode,
          currentUser: null,
          hydrated: true,
          loading: false,
          error: null,
        });
        return;
      }
    }

    set({ storageMode: mode, loading: true, error: null });
    try {
      const repo = getStudioRepository(mode);
      const user = initialUser ?? (await repo.getCurrentUser());
      if (!user) {
        set({
          currentUser: null,
          hydrated: true,
          loading: false,
        });
        return;
      }

      const snapshot = await repo.loadSnapshot();
      set({
        currentUser: user,
        professionals: snapshot.professionals,
        staff: snapshot.staff,
        users: snapshot.users ?? [],
        services: snapshot.services,
        clients: snapshot.clients,
        appointments: snapshot.appointments,
        transactions: snapshot.transactions,
        schedule: normalizeWeeklySchedule(snapshot.schedule),
        blockedDates: snapshot.blockedDates ?? [],
        hydrated: true,
        loading: false,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudieron cargar los datos del estudio';
      set({
        currentUser: null,
        loading: false,
        error: message,
        hydrated: true,
      });
      toast.error(message);
    }
  },

  refreshSnapshot: async (options) => {
    const state = get();
    if (!state.currentUser) return;
    const repo = getStudioRepository(state.storageMode);
    try {
      const snapshot = await repo.loadSnapshot();
      set({
        professionals: snapshot.professionals,
        staff: snapshot.staff,
        users: snapshot.users ?? state.users,
        services: snapshot.services,
        clients: snapshot.clients,
        appointments: snapshot.appointments,
        transactions: snapshot.transactions,
        schedule: normalizeWeeklySchedule(snapshot.schedule),
        blockedDates: snapshot.blockedDates ?? [],
      });
      if (!options?.silent) {
        toast.success('Agenda actualizada');
      }
    } catch (error) {
      if (!options?.silent) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'No se pudo actualizar la agenda'
        );
      }
    }
  },

  login: async (input) => {
    const repo = getStudioRepository(get().storageMode);
    set({ loading: true, error: null });
    try {
      const user = await repo.login(input);
      const snapshot = await repo.loadSnapshot();
      set({
        currentUser: user,
        professionals: snapshot.professionals,
        staff: snapshot.staff,
        users: snapshot.users ?? [],
        services: snapshot.services,
        clients: snapshot.clients,
        appointments: snapshot.appointments,
        transactions: snapshot.transactions,
        schedule: normalizeWeeklySchedule(snapshot.schedule),
        blockedDates: snapshot.blockedDates ?? [],
        hydrated: true,
        loading: false,
        error: null,
      });
      toast.success(`Bienvenida, ${user.displayName}`);
      return { ok: true };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No se pudo iniciar sesión';
      set({ loading: false });
      return { ok: false, error: message };
    }
  },

  logout: async () => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.logout();
    } catch {
      // Limpia el estado local incluso si fallara el request
    }
    set({
      currentUser: null,
      professionals: [],
      staff: [],
      users: [],
      services: [],
      clients: [],
      appointments: [],
      transactions: [],
      schedule: cloneWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE),
      blockedDates: [],
      appointmentModal: { open: false, editingId: null },
      checkoutModal: { open: false, appointmentId: null },
      serviceModal: { open: false, editingId: null },
      clientModal: { open: false, editingId: null },
      transactionModal: { open: false },
      userModal: { open: false, editingId: null },
      shareBookingModal: { open: false },
      confirmModal: { open: false, title: '', message: '', onConfirm: null },
    });
    toast.success('Sesión cerrada');
  },

  saveUser: async (input, editingId) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      if (editingId) {
        const updated = await repo.updateUser(
          editingId,
          input as UpdateUserFormInput
        );
        set((state) => {
          const nextUsers = state.users.map((u) =>
            u.id === editingId ? updated : u
          );
          const { staff, professionals } =
            deriveStaffAndProfessionals(nextUsers);
          return {
            users: nextUsers,
            staff,
            professionals,
            currentUser:
              state.currentUser?.id === editingId ? updated : state.currentUser,
            userModal: { open: false, editingId: null },
          };
        });
        toast.success('Usuario actualizado');
      } else {
        const created = await repo.createUser(input as CreateUserFormInput);
        set((state) => {
          const nextUsers = [...state.users, created];
          const { staff, professionals } =
            deriveStaffAndProfessionals(nextUsers);
          return {
            users: nextUsers,
            staff,
            professionals,
            userModal: { open: false, editingId: null },
          };
        });
        toast.success(`Usuario @${created.username} creado`);
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al guardar el usuario'
      );
      return false;
    }
  },

  toggleUserActive: async (user) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const updated = await repo.updateUser(user.id, {
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        active: !user.active,
        password: '',
      });
      set((state) => {
        const nextUsers = state.users.map((u) =>
          u.id === user.id ? updated : u
        );
        const { staff, professionals } = deriveStaffAndProfessionals(nextUsers);
        return { users: nextUsers, staff, professionals };
      });
      toast.success(
        updated.active
          ? `Usuario @${updated.username} activado`
          : `Usuario @${updated.username} desactivado`
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo actualizar el estado del usuario'
      );
    }
  },

  deleteUser: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteUser(id);
      set((state) => {
        const nextUsers = state.users.filter((u) => u.id !== id);
        const { staff, professionals } = deriveStaffAndProfessionals(nextUsers);
        return { users: nextUsers, staff, professionals };
      });
      toast.success('Usuario eliminado');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'No se pudo eliminar el usuario'
      );
    }
  },

  saveAppointment: async (input, editingId) => {
    const stateBefore = get();
    const repo = getStudioRepository(stateBefore.storageMode);
    const previousDeposit = editingId
      ? stateBefore.appointments.find((a) => a.id === editingId)?.deposit ?? 0
      : 0;
    const nextDeposit = input.deposit ?? 0;

    try {
      if (editingId) {
        const updated = await repo.updateAppointment(editingId, input);
        set((state) => ({
          appointments: state.appointments.map((apt) =>
            apt.id === editingId ? updated : apt
          ),
          appointmentModal: { open: false, editingId: null },
        }));
        toast.success(
          nextDeposit > 0 && nextDeposit !== previousDeposit
            ? `Turno actualizado y seña de ${formatARS(nextDeposit)} registrada en Caja`
            : 'Turno actualizado'
        );
      } else {
        const created = await repo.createAppointment(input);
        set((state) => ({
          appointments: [...state.appointments, created],
          appointmentModal: { open: false, editingId: null },
        }));
        toast.success(
          nextDeposit > 0
            ? `Turno agendado y seña de ${formatARS(nextDeposit)} registrada en Caja`
            : 'Nuevo turno agendado'
        );
      }

      if (
        canViewFinances(get().currentUser) &&
        (nextDeposit > 0 || previousDeposit > 0)
      ) {
        void get().refreshSnapshot({ silent: true });
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al guardar el turno'
      );
      return false;
    }
  },

  changeAppointmentStatus: async (id, status) => {
    if (status === 'Completado') {
      get().openCheckoutModal(id);
      return;
    }
    const repo = getStudioRepository(get().storageMode);
    try {
      const updated = await repo.updateAppointmentStatus(id, status);
      set((state) => ({
        appointments: state.appointments.map((apt) =>
          apt.id === id ? updated : apt
        ),
      }));
      toast.success(`Estado actualizado a "${status}"`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo actualizar el estado'
      );
    }
  },

  checkoutAppointment: async (id, input) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const result = await repo.checkoutAppointment(id, input);
      const depositPaid = result.appointment.deposit ?? 0;
      set((state) => ({
        appointments: state.appointments.map((apt) =>
          apt.id === id ? result.appointment : apt
        ),
        transactions:
          canViewFinances(state.currentUser) && result.transaction
            ? [result.transaction, ...state.transactions]
            : state.transactions,
        clients: result.client
          ? state.clients.map((cli) =>
              cli.id === result.client!.id ? result.client! : cli
            )
          : state.clients,
        checkoutModal: { open: false, appointmentId: null },
      }));
      if (input.amount === 0 && depositPaid > 0) {
        toast.success('Turno completado (ya estaba abonado con seña)');
      } else if (depositPaid > 0) {
        toast.success(
          `Saldo de ${formatARS(input.amount)} registrado en Caja`
        );
      } else {
        toast.success(`Cobro de ${formatARS(input.amount)} registrado en Caja`);
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al confirmar el cobro'
      );
      return false;
    }
  },

  deleteAppointment: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteAppointment(id);
      set((state) => ({
        appointments: state.appointments.filter((apt) => apt.id !== id),
      }));
      toast.success('Turno eliminado');
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'No se pudo eliminar el turno'
      );
    }
  },

  saveService: async (input, editingId) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      if (editingId) {
        const updated = await repo.updateService(editingId, input);
        set((state) => ({
          services: state.services.map((srv) =>
            srv.id === editingId ? updated : srv
          ),
          serviceModal: { open: false, editingId: null },
        }));
        toast.success('Servicio actualizado');
      } else {
        const created = await repo.createService(input);
        set((state) => ({
          services: [...state.services, created],
          serviceModal: { open: false, editingId: null },
        }));
        toast.success('Servicio agregado al catálogo');
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al guardar el servicio'
      );
      return false;
    }
  },

  deleteService: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteService(id);
      set((state) => ({
        services: state.services.filter((srv) => srv.id !== id),
      }));
      toast.success('Servicio eliminado');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar el servicio'
      );
    }
  },

  saveClient: async (input, editingId) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      if (editingId) {
        const updated = await repo.updateClient(editingId, input);
        set((state) => ({
          clients: state.clients.map((cli) =>
            cli.id === editingId ? updated : cli
          ),
          clientModal: { open: false, editingId: null },
        }));
        toast.success('Ficha de clienta actualizada');
      } else {
        const created = await repo.createClient(input);
        set((state) => ({
          clients: [created, ...state.clients],
          clientModal: { open: false, editingId: null },
        }));
        toast.success('Clienta registrada');
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al guardar la clienta'
      );
      return false;
    }
  },

  createClientInline: async (input) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const created = await repo.createClient(input);
      set((state) => ({
        clients: [created, ...state.clients],
      }));
      toast.success(`Clienta "${created.name}" registrada`);
      return created;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Error al registrar la clienta'
      );
      return null;
    }
  },

  deleteClient: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteClient(id);
      set((state) => ({
        clients: state.clients.filter((cli) => cli.id !== id),
      }));
      toast.success('Clienta eliminada');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar la clienta'
      );
    }
  },

  createTransaction: async (input) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const created = await repo.createTransaction(input);
      set((state) => ({
        transactions: [created, ...state.transactions],
        transactionModal: { open: false },
      }));
      toast.success(`${input.type} registrado en Caja`);
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo registrar el movimiento'
      );
      return false;
    }
  },

  deleteTransaction: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteTransaction(id);
      set((state) => ({
        transactions: state.transactions.filter((tx) => tx.id !== id),
      }));
      toast.success('Movimiento eliminado');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar el movimiento'
      );
    }
  },

  saveSchedule: async (input) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const saved = await repo.updateSchedule(input);
      set({ schedule: normalizeWeeklySchedule(saved) });
      toast.success('Horarios de atención guardados');
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudieron guardar los horarios'
      );
      return false;
    }
  },

  createBlockedDate: async (input) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const created = await repo.createBlockedDate(input);
      set((state) => ({
        blockedDates: [...state.blockedDates, created].toSorted((a, b) =>
          a.date.localeCompare(b.date)
        ),
      }));
      toast.success(
        created.professional
          ? `Día libre guardado para ${created.professional}`
          : 'Día feriado / cerrado guardado para todo el salón'
      );
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo bloquear la fecha'
      );
      return false;
    }
  },

  deleteBlockedDate: async (id) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      await repo.deleteBlockedDate(id);
      set((state) => ({
        blockedDates: state.blockedDates.filter((b) => b.id !== id),
      }));
      toast.success('Bloqueo eliminado');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar el bloqueo'
      );
    }
  },

  openAppointmentModal: (
    editingId = null,
    defaultDate,
    defaultTime,
    defaultProfessional
  ) =>
    set({
      appointmentModal: {
        open: true,
        editingId: editingId ?? null,
        defaultDate,
        defaultTime,
        defaultProfessional,
      },
    }),
  closeAppointmentModal: () =>
    set({ appointmentModal: { open: false, editingId: null } }),

  openCheckoutModal: (appointmentId) =>
    set({ checkoutModal: { open: true, appointmentId } }),
  closeCheckoutModal: () =>
    set({ checkoutModal: { open: false, appointmentId: null } }),

  openServiceModal: (editingId = null) =>
    set({ serviceModal: { open: true, editingId: editingId ?? null } }),
  closeServiceModal: () =>
    set({ serviceModal: { open: false, editingId: null } }),

  openClientModal: (editingId = null) =>
    set({ clientModal: { open: true, editingId: editingId ?? null } }),
  closeClientModal: () =>
    set({ clientModal: { open: false, editingId: null } }),

  openTransactionModal: () => set({ transactionModal: { open: true } }),
  closeTransactionModal: () => set({ transactionModal: { open: false } }),

  openUserModal: (editingId = null) =>
    set({ userModal: { open: true, editingId: editingId ?? null } }),
  closeUserModal: () =>
    set({ userModal: { open: false, editingId: null } }),

  openShareBookingModal: () => set({ shareBookingModal: { open: true } }),
  closeShareBookingModal: () => set({ shareBookingModal: { open: false } }),

  openConfirmModal: (title, message, onConfirm) =>
    set({ confirmModal: { open: true, title, message, onConfirm } }),
  closeConfirmModal: () =>
    set({
      confirmModal: { open: false, title: '', message: '', onConfirm: null },
    }),
}));
