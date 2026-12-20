import { BRAND } from '@/lib/brand';
import { generateId, getTodayISO } from '@/lib/formatters';
import { getSeedData } from '@/lib/seed-data';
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
  CheckoutResult,
  Client,
  Service,
  StorageMode,
  StudioSnapshot,
  Transaction,
  TransactionCategory,
} from '@/types/studio';

const STORAGE_KEY = BRAND.storageKey;
const LEGACY_STORAGE_KEYS = [
  'aura_beauty_studio_data_v2',
  'aura_beauty_studio_data_v1',
];

export interface StudioRepository {
  loadSnapshot(): Promise<StudioSnapshot>;
  resetDemoData(): Promise<StudioSnapshot>;
  createAppointment(input: AppointmentFormInput): Promise<Appointment>;
  updateAppointment(
    id: string,
    input: AppointmentFormInput
  ): Promise<Appointment>;
  updateAppointmentStatus(
    id: string,
    status: AppointmentStatus
  ): Promise<Appointment>;
  checkoutAppointment(
    id: string,
    input: CheckoutFormInput
  ): Promise<CheckoutResult>;
  deleteAppointment(id: string): Promise<void>;
  createService(input: ServiceFormInput): Promise<Service>;
  updateService(id: string, input: ServiceFormInput): Promise<Service>;
  deleteService(id: string): Promise<void>;
  createClient(input: ClientFormInput): Promise<Client>;
  updateClient(id: string, input: ClientFormInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;
  createTransaction(input: TransactionFormInput): Promise<Transaction>;
  deleteTransaction(id: string): Promise<void>;
}

function readLocalSnapshot(): StudioSnapshot {
  if (typeof window === 'undefined') {
    return getSeedData();
  }

  try {
    const rawCurrent = window.localStorage.getItem(STORAGE_KEY);
    if (rawCurrent) {
      return JSON.parse(rawCurrent) as StudioSnapshot;
    }

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const rawLegacy = window.localStorage.getItem(legacyKey);
      if (rawLegacy) {
        const migrated = JSON.parse(rawLegacy) as StudioSnapshot;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // Fallback limpio a datos seed si el storage estuviera corrupto
  }

  const seed = getSeedData();
  writeLocalSnapshot(seed);
  return seed;
}

function writeLocalSnapshot(snapshot: StudioSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignora errores de cuota en modo privado
  }
}

function createLocalStudioRepository(): StudioRepository {
  return {
    async loadSnapshot() {
      return readLocalSnapshot();
    },

    async resetDemoData() {
      const seed = getSeedData();
      writeLocalSnapshot(seed);
      return seed;
    },

    async createAppointment(input) {
      const data = readLocalSnapshot();
      const created: Appointment = {
        id: generateId('apt'),
        clientId: input.clientId,
        serviceId: input.serviceId,
        price: input.price,
        duration: input.duration,
        date: input.date,
        time: input.time,
        professional: input.professional,
        status: input.status,
        notes: input.notes ?? '',
      };
      data.appointments = [...data.appointments, created];
      writeLocalSnapshot(data);
      return created;
    },

    async updateAppointment(id, input) {
      const data = readLocalSnapshot();
      const updated: Appointment = {
        id,
        clientId: input.clientId,
        serviceId: input.serviceId,
        price: input.price,
        duration: input.duration,
        date: input.date,
        time: input.time,
        professional: input.professional,
        status: input.status,
        notes: input.notes ?? '',
      };
      data.appointments = data.appointments.map((apt) =>
        apt.id === id ? updated : apt
      );
      writeLocalSnapshot(data);
      return updated;
    },

    async updateAppointmentStatus(id, status) {
      const data = readLocalSnapshot();
      let updated: Appointment | null = null;
      data.appointments = data.appointments.map((apt) => {
        if (apt.id === id) {
          updated = { ...apt, status };
          return updated;
        }
        return apt;
      });
      if (!updated) throw new Error('Turno no encontrado');
      writeLocalSnapshot(data);
      return updated;
    },

    async checkoutAppointment(id, input) {
      const data = readLocalSnapshot();
      const existing = data.appointments.find((apt) => apt.id === id);
      if (!existing) throw new Error('Turno no encontrado');

      const client =
        data.clients.find((c) => c.id === existing.clientId) ?? null;
      const service =
        data.services.find((s) => s.id === existing.serviceId) ?? null;

      const updatedApt: Appointment = {
        ...existing,
        status: 'Completado',
        price: input.amount,
      };

      const transaction: Transaction = {
        id: generateId('tx'),
        type: 'Ingreso',
        concept: `${service?.name ?? 'Servicio'} — ${client?.name ?? 'Clienta'}`,
        amount: input.amount,
        date: getTodayISO(),
        method: input.method,
        category: (service?.category as TransactionCategory) ?? 'Manicura',
        appointmentId: id,
      };

      let updatedClient: Client | null = null;
      data.clients = data.clients.map((c) => {
        if (c.id === existing.clientId) {
          updatedClient = {
            ...c,
            visits: (c.visits || 0) + 1,
            totalSpent: (c.totalSpent || 0) + input.amount,
          };
          return updatedClient;
        }
        return c;
      });

      data.appointments = data.appointments.map((apt) =>
        apt.id === id ? updatedApt : apt
      );
      data.transactions = [transaction, ...data.transactions];
      writeLocalSnapshot(data);

      return {
        appointment: updatedApt,
        transaction,
        client: updatedClient,
      };
    },

    async deleteAppointment(id) {
      const data = readLocalSnapshot();
      data.appointments = data.appointments.filter((apt) => apt.id !== id);
      writeLocalSnapshot(data);
    },

    async createService(input) {
      const data = readLocalSnapshot();
      const created: Service = {
        id: generateId('srv'),
        name: input.name,
        category: input.category,
        price: input.price,
        duration: input.duration,
        desc: input.desc ?? '',
      };
      data.services = [...data.services, created];
      writeLocalSnapshot(data);
      return created;
    },

    async updateService(id, input) {
      const data = readLocalSnapshot();
      const updated: Service = {
        id,
        name: input.name,
        category: input.category,
        price: input.price,
        duration: input.duration,
        desc: input.desc ?? '',
      };
      data.services = data.services.map((srv) =>
        srv.id === id ? updated : srv
      );
      writeLocalSnapshot(data);
      return updated;
    },

    async deleteService(id) {
      const data = readLocalSnapshot();
      data.services = data.services.filter((srv) => srv.id !== id);
      writeLocalSnapshot(data);
    },

    async createClient(input) {
      const data = readLocalSnapshot();
      const created: Client = {
        id: generateId('cli'),
        name: input.name,
        phone: input.phone,
        instagram: input.instagram ?? '',
        notes: input.notes ?? '',
        visits: 0,
        totalSpent: 0,
      };
      data.clients = [created, ...data.clients];
      writeLocalSnapshot(data);
      return created;
    },

    async updateClient(id, input) {
      const data = readLocalSnapshot();
      let updated: Client | null = null;
      data.clients = data.clients.map((cli) => {
        if (cli.id === id) {
          updated = {
            ...cli,
            name: input.name,
            phone: input.phone,
            instagram: input.instagram ?? '',
            notes: input.notes ?? '',
          };
          return updated;
        }
        return cli;
      });
      if (!updated) throw new Error('Clienta no encontrada');
      writeLocalSnapshot(data);
      return updated;
    },

    async deleteClient(id) {
      const data = readLocalSnapshot();
      data.clients = data.clients.filter((cli) => cli.id !== id);
      writeLocalSnapshot(data);
    },

    async createTransaction(input) {
      const data = readLocalSnapshot();
      const created: Transaction = {
        id: generateId('tx'),
        type: input.type,
        concept: input.concept,
        amount: input.amount,
        date: input.date,
        method: input.method,
        category:
          input.category ?? (input.type === 'Ingreso' ? 'Otros' : 'Egreso'),
        appointmentId: null,
      };
      data.transactions = [created, ...data.transactions];
      writeLocalSnapshot(data);
      return created;
    },

    async deleteTransaction(id) {
      const data = readLocalSnapshot();
      data.transactions = data.transactions.filter((tx) => tx.id !== id);
      writeLocalSnapshot(data);
    },
  };
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.error === 'string'
        ? payload.error
        : 'No se pudo completar la operación en el servidor'
    );
  }
  return payload as T;
}

function createApiStudioRepository(): StudioRepository {
  return {
    async loadSnapshot() {
      const res = await apiRequest<{ data: StudioSnapshot }>('/api/studio', {
        cache: 'no-store',
      });
      return res.data;
    },

    async resetDemoData() {
      const res = await apiRequest<{ data: StudioSnapshot }>(
        '/api/studio/reset',
        { method: 'POST' }
      );
      return res.data;
    },

    async createAppointment(input) {
      const res = await apiRequest<{ data: Appointment }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.data;
    },

    async updateAppointment(id, input) {
      const res = await apiRequest<{ data: Appointment }>(
        `/api/appointments/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async updateAppointmentStatus(id, status) {
      const res = await apiRequest<{ data: Appointment }>(
        `/api/appointments/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      return res.data;
    },

    async checkoutAppointment(id, input) {
      const res = await apiRequest<{ data: CheckoutResult }>(
        `/api/appointments/${encodeURIComponent(id)}/checkout`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async deleteAppointment(id) {
      await apiRequest(`/api/appointments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async createService(input) {
      const res = await apiRequest<{ data: Service }>('/api/services', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.data;
    },

    async updateService(id, input) {
      const res = await apiRequest<{ data: Service }>(
        `/api/services/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async deleteService(id) {
      await apiRequest(`/api/services/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async createClient(input) {
      const res = await apiRequest<{ data: Client }>('/api/clients', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.data;
    },

    async updateClient(id, input) {
      const res = await apiRequest<{ data: Client }>(
        `/api/clients/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async deleteClient(id) {
      await apiRequest(`/api/clients/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },

    async createTransaction(input) {
      const res = await apiRequest<{ data: Transaction }>('/api/transactions', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.data;
    },

    async deleteTransaction(id) {
      await apiRequest(`/api/transactions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
  };
}

export function getStudioRepository(mode: StorageMode): StudioRepository {
  return mode === 'postgres'
    ? createApiStudioRepository()
    : createLocalStudioRepository();
}
