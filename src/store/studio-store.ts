'use client';

import { toast } from 'sonner';
import { create } from 'zustand';
import { formatARS } from '@/lib/formatters';
import { getStudioRepository } from '@/lib/repositories/studio-repository';
import { DEFAULT_PROFESSIONALS } from '@/lib/seed-data';
import type {
  AppointmentFormInput,
  CheckoutFormInput,
  ClientFormInput,
  ServiceFormInput,
  TransactionFormInput,
} from '@/lib/validators';
import type {
  Appointment,
  AppointmentStatus,
  Client,
  Service,
  StorageMode,
  StudioSnapshot,
  Transaction,
} from '@/types/studio';

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  onConfirm: (() => Promise<void> | void) | null;
}

interface StudioState {
  storageMode: StorageMode;
  hydrated: boolean;
  loading: boolean;
  error: string | null;

  professionals: string[];
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];

  // Modales compartidos
  appointmentModal: {
    open: boolean;
    editingId: string | null;
    defaultDate?: string;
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
  confirmModal: ConfirmDialogState;

  // Inicialización
  initialize: (mode: StorageMode, initialData?: StudioSnapshot | null) => Promise<void>;
  resetDemoData: () => Promise<void>;

  // Acciones de dominio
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
  deleteClient: (id: string) => Promise<void>;

  createTransaction: (input: TransactionFormInput) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<void>;

  // Control de modales
  openAppointmentModal: (editingId?: string | null, defaultDate?: string) => void;
  closeAppointmentModal: () => void;
  openCheckoutModal: (appointmentId: string) => void;
  closeCheckoutModal: () => void;
  openServiceModal: (editingId?: string | null) => void;
  closeServiceModal: () => void;
  openClientModal: (editingId?: string | null) => void;
  closeClientModal: () => void;
  openTransactionModal: () => void;
  closeTransactionModal: () => void;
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

  professionals: [...DEFAULT_PROFESSIONALS],
  services: [],
  clients: [],
  appointments: [],
  transactions: [],

  appointmentModal: { open: false, editingId: null },
  checkoutModal: { open: false, appointmentId: null },
  serviceModal: { open: false, editingId: null },
  clientModal: { open: false, editingId: null },
  transactionModal: { open: false },
  confirmModal: { open: false, title: '', message: '', onConfirm: null },

  initialize: async (mode, initialData) => {
    if (get().hydrated && get().storageMode === mode) return;

    if (initialData) {
      set({
        storageMode: mode,
        professionals: initialData.professionals,
        services: initialData.services,
        clients: initialData.clients,
        appointments: initialData.appointments,
        transactions: initialData.transactions,
        hydrated: true,
        loading: false,
        error: null,
      });
      return;
    }

    set({ storageMode: mode, loading: true, error: null });
    try {
      const repo = getStudioRepository(mode);
      const snapshot = await repo.loadSnapshot();
      set({
        professionals: snapshot.professionals,
        services: snapshot.services,
        clients: snapshot.clients,
        appointments: snapshot.appointments,
        transactions: snapshot.transactions,
        hydrated: true,
        loading: false,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudieron cargar los datos del estudio';
      set({ loading: false, error: message, hydrated: true });
      toast.error(message);
    }
  },

  resetDemoData: async () => {
    const repo = getStudioRepository(get().storageMode);
    try {
      const snapshot = await repo.resetDemoData();
      set({
        professionals: snapshot.professionals,
        services: snapshot.services,
        clients: snapshot.clients,
        appointments: snapshot.appointments,
        transactions: snapshot.transactions,
      });
      toast.success('Datos de ejemplo restaurados correctamente');
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudieron restaurar los datos'
      );
    }
  },

  saveAppointment: async (input, editingId) => {
    const repo = getStudioRepository(get().storageMode);
    try {
      if (editingId) {
        const updated = await repo.updateAppointment(editingId, input);
        set((state) => ({
          appointments: state.appointments.map((apt) =>
            apt.id === editingId ? updated : apt
          ),
          appointmentModal: { open: false, editingId: null },
        }));
        toast.success('Turno actualizado');
      } else {
        const created = await repo.createAppointment(input);
        set((state) => ({
          appointments: [...state.appointments, created],
          appointmentModal: { open: false, editingId: null },
        }));
        toast.success('Nuevo turno agendado');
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
      set((state) => ({
        appointments: state.appointments.map((apt) =>
          apt.id === id ? result.appointment : apt
        ),
        transactions: [result.transaction, ...state.transactions],
        clients: result.client
          ? state.clients.map((cli) =>
              cli.id === result.client!.id ? result.client! : cli
            )
          : state.clients,
        checkoutModal: { open: false, appointmentId: null },
      }));
      toast.success(`Cobro de ${formatARS(input.amount)} registrado en Caja`);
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

  openAppointmentModal: (editingId = null, defaultDate) =>
    set({
      appointmentModal: {
        open: true,
        editingId: editingId ?? null,
        defaultDate,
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

  openConfirmModal: (title, message, onConfirm) =>
    set({ confirmModal: { open: true, title, message, onConfirm } }),
  closeConfirmModal: () =>
    set({
      confirmModal: { open: false, title: '', message: '', onConfirm: null },
    }),
}));
