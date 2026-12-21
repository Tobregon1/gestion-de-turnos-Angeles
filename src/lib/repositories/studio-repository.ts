import { hashLocalPassword, verifyLocalPassword } from '@/lib/auth-local';
import { normalizeWeeklySchedule } from '@/lib/availability';
import { BRAND } from '@/lib/brand';
import { generateId, getTodayISO } from '@/lib/formatters';
import {
  canAccessRubro,
  canManageBlockedDate,
  filterSnapshotForUser,
  isAdmin,
} from '@/lib/permissions';
import { DEFAULT_USER_ACCOUNTS, getSeedData } from '@/lib/seed-data';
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
  CheckoutResult,
  Client,
  Service,
  StaffMember,
  StorageMode,
  StudioSnapshot,
  StudioUser,
  Transaction,
  TransactionCategory,
  WeeklyScheduleConfig,
} from '@/types/studio';

const STORAGE_KEY = BRAND.storageKey;
const USERS_STORAGE_KEY = 'angeles_users_v2';
const SESSION_STORAGE_KEY = 'angeles_session_v2';
const LEGACY_STORAGE_KEYS = [
  'aura_beauty_studio_data_v2',
  'aura_beauty_studio_data_v1',
];

interface LocalStoredUser extends StudioUser {
  passwordHash: string;
}

export interface StudioRepository {
  getCurrentUser(): Promise<StudioUser | null>;
  login(
    input: LoginFormInput
  ): Promise<{ user: StudioUser; snapshot: StudioSnapshot }>;
  logout(): Promise<void>;
  loadSnapshot(): Promise<StudioSnapshot>;
  createUser(input: CreateUserFormInput): Promise<StudioUser>;
  updateUser(id: string, input: UpdateUserFormInput): Promise<StudioUser>;
  deleteUser(id: string): Promise<void>;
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
  updateSchedule(input: WeeklyScheduleInput): Promise<WeeklyScheduleConfig>;
  createBlockedDate(input: BlockedDateFormInput): Promise<BlockedDate>;
  deleteBlockedDate(id: string): Promise<void>;
}

function toPublicUser(user: LocalStoredUser): StudioUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
  };
}

function toStaffMember(user: StudioUser): StaffMember {
  return {
    id: user.id,
    displayName: user.displayName,
    role: user.role,
    active: user.active,
  };
}

function buildSeedLocalUsers(): LocalStoredUser[] {
  const createdAt = new Date().toISOString();
  return DEFAULT_USER_ACCOUNTS.map((acc) => ({
    id: acc.id,
    username: acc.username,
    displayName: acc.displayName,
    role: acc.role,
    active: acc.active,
    createdAt,
    passwordHash: hashLocalPassword(acc.demoPassword, `seed_${acc.id}`),
  }));
}

function readLocalUsers(): LocalStoredUser[] {
  if (typeof window === 'undefined') {
    return buildSeedLocalUsers();
  }

  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalStoredUser[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback al seed si localStorage estuviera corrupto
  }

  const seeded = buildSeedLocalUsers();
  writeLocalUsers(seeded);
  return seeded;
}

function writeLocalUsers(users: LocalStoredUser[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignora errores de cuota en modo privado
  }
}

function readLocalSessionUserId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string };
    return typeof parsed.userId === 'string' ? parsed.userId : null;
  } catch {
    return null;
  }
}

function writeLocalSessionUserId(userId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!userId) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ userId })
      );
    }
  } catch {
    // Ignora errores de cuota
  }
}

function resolveLocalCurrentUser(): StudioUser | null {
  const userId = readLocalSessionUserId();
  if (!userId) return null;
  const users = readLocalUsers();
  const found = users.find((u) => u.id === userId && u.active);
  if (!found) {
    writeLocalSessionUserId(null);
    return null;
  }
  return toPublicUser(found);
}

function requireLocalUser(): StudioUser {
  const user = resolveLocalCurrentUser();
  if (!user) {
    throw new Error('Necesitás iniciar sesión para continuar');
  }
  return user;
}

function requireLocalAdmin(): StudioUser {
  const user = requireLocalUser();
  if (!isAdmin(user)) {
    throw new Error('Solo los administradores pueden realizar esta acción');
  }
  return user;
}

function readRawLocalSnapshot(): StudioSnapshot {
  if (typeof window === 'undefined') {
    return getSeedData();
  }

  try {
    const rawCurrent = window.localStorage.getItem(STORAGE_KEY);
    if (rawCurrent) {
      return hydrateLocalUsersIntoSnapshot(
        JSON.parse(rawCurrent) as StudioSnapshot
      );
    }

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const rawLegacy = window.localStorage.getItem(legacyKey);
      if (rawLegacy) {
        const migrated = hydrateLocalUsersIntoSnapshot(
          JSON.parse(rawLegacy) as StudioSnapshot
        );
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // Fallback limpio a datos seed si el storage estuviera corrupto
  }

  const seed = hydrateLocalUsersIntoSnapshot(getSeedData());
  writeLocalSnapshot(seed);
  return seed;
}

function hydrateLocalUsersIntoSnapshot(
  snapshot: StudioSnapshot
): StudioSnapshot {
  const localUsers = readLocalUsers().map(toPublicUser);
  const staff = localUsers.map(toStaffMember);
  const professionals = staff
    .filter((m) => m.active && m.role !== 'admin')
    .map((m) => m.displayName);

  return {
    ...snapshot,
    users: localUsers,
    staff,
    professionals:
      professionals.length > 0 ? professionals : snapshot.professionals ?? [],
    schedule: normalizeWeeklySchedule(snapshot.schedule),
    blockedDates: Array.isArray(snapshot.blockedDates)
      ? snapshot.blockedDates
      : [],
  };
}

function writeLocalSnapshot(snapshot: StudioSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const persisted = {
      professionals: snapshot.professionals,
      services: snapshot.services,
      clients: snapshot.clients,
      appointments: snapshot.appointments,
      transactions: snapshot.transactions,
      schedule: normalizeWeeklySchedule(snapshot.schedule),
      blockedDates: snapshot.blockedDates ?? [],
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  } catch {
    // Ignora errores de cuota en modo privado
  }
}

function createLocalStudioRepository(): StudioRepository {
  return {
    async getCurrentUser() {
      return resolveLocalCurrentUser();
    },

    async login(input) {
      const normalizedUsername = input.username.trim().toLowerCase();
      const users = readLocalUsers();
      const found = users.find((u) => u.username === normalizedUsername);

      if (!found || !verifyLocalPassword(input.password, found.passwordHash)) {
        throw new Error('Usuario o contraseña incorrectos');
      }

      if (!found.active) {
        throw new Error(
          'Tu usuario está desactivado. Contactá a un administrador.'
        );
      }

      writeLocalSessionUserId(found.id);
      const user = toPublicUser(found);
      const snapshot = filterSnapshotForUser(readRawLocalSnapshot(), user);
      return { user, snapshot };
    },

    async logout() {
      writeLocalSessionUserId(null);
    },

    async loadSnapshot() {
      const user = requireLocalUser();
      const raw = readRawLocalSnapshot();
      return filterSnapshotForUser(raw, user);
    },

    async createUser(input) {
      requireLocalAdmin();
      const users = readLocalUsers();
      const normalizedUsername = input.username.trim().toLowerCase();

      if (users.some((u) => u.username === normalizedUsername)) {
        throw new Error(`El usuario "@${normalizedUsername}" ya existe`);
      }

      const created: LocalStoredUser = {
        id: generateId('usr'),
        username: normalizedUsername,
        displayName: input.displayName.trim(),
        role: input.role,
        active: input.active,
        createdAt: new Date().toISOString(),
        passwordHash: hashLocalPassword(input.password),
      };

      writeLocalUsers([...users, created]);
      return toPublicUser(created);
    },

    async updateUser(id, input) {
      const actor = requireLocalAdmin();
      const users = readLocalUsers();
      const existing = users.find((u) => u.id === id);
      if (!existing) throw new Error('Usuario no encontrado');

      if (id === actor.id && (!input.active || input.role !== 'admin')) {
        throw new Error(
          'No podés quitarte permisos de Admin ni desactivar tu propia cuenta.'
        );
      }

      const wasActiveAdmin = existing.role === 'admin' && existing.active;
      const willBeActiveAdmin = input.role === 'admin' && input.active;
      if (wasActiveAdmin && !willBeActiveAdmin) {
        const otherActiveAdmins = users.filter(
          (u) => u.id !== id && u.role === 'admin' && u.active
        );
        if (otherActiveAdmins.length === 0) {
          throw new Error(
            'Debe quedar al menos una cuenta Admin activa en el sistema.'
          );
        }
      }

      const normalizedUsername = input.username.trim().toLowerCase();
      if (
        users.some((u) => u.id !== id && u.username === normalizedUsername)
      ) {
        throw new Error(`El usuario "@${normalizedUsername}" ya está en uso`);
      }

      const updated: LocalStoredUser = {
        ...existing,
        username: normalizedUsername,
        displayName: input.displayName.trim(),
        role: input.role,
        active: input.active,
        passwordHash:
          input.password && input.password.length > 0
            ? hashLocalPassword(input.password)
            : existing.passwordHash,
      };

      writeLocalUsers(users.map((u) => (u.id === id ? updated : u)));
      return toPublicUser(updated);
    },

    async deleteUser(id) {
      const actor = requireLocalAdmin();
      if (id === actor.id) {
        throw new Error('No podés eliminar tu propia cuenta activa.');
      }

      const users = readLocalUsers();
      const existing = users.find((u) => u.id === id);
      if (!existing) throw new Error('Usuario no encontrado');

      if (existing.role === 'admin' && existing.active) {
        const otherActiveAdmins = users.filter(
          (u) => u.id !== id && u.role === 'admin' && u.active
        );
        if (otherActiveAdmins.length === 0) {
          throw new Error(
            'Debe quedar al menos una cuenta Admin activa en el sistema.'
          );
        }
      }

      writeLocalUsers(users.filter((u) => u.id !== id));
    },

    async createAppointment(input) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const service = data.services.find((s) => s.id === input.serviceId);
      if (!service) throw new Error('El servicio seleccionado no existe');
      if (!canAccessRubro(user, service.category)) {
        throw new Error(
          `No tenés permisos para agendar turnos de ${service.category}`
        );
      }

      const deposit = Math.max(0, input.deposit ?? 0);
      const depositMethod =
        deposit > 0 ? (input.depositMethod ?? 'Transferencia') : null;

      const created: Appointment = {
        id: generateId('apt'),
        clientId: input.clientId,
        serviceId: input.serviceId,
        price: input.price,
        deposit,
        depositMethod,
        duration: input.duration,
        date: input.date,
        time: input.time,
        professional: input.professional,
        status: input.status,
        notes: input.notes ?? '',
      };
      data.appointments = [...data.appointments, created];

      if (deposit > 0 && depositMethod) {
        const client = data.clients.find((c) => c.id === input.clientId);
        const depositTx: Transaction = {
          id: generateId('tx'),
          type: 'Ingreso',
          concept: `Seña · ${service.name} — ${client?.name ?? 'Clienta'}`,
          amount: deposit,
          date: getTodayISO(),
          method: depositMethod,
          category: (service.category as TransactionCategory) ?? 'Manicura',
          appointmentId: created.id,
        };
        data.transactions = [depositTx, ...data.transactions];
      }

      writeLocalSnapshot(data);
      return created;
    },

    async updateAppointment(id, input) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.appointments.find((apt) => apt.id === id);
      if (!existing) throw new Error('Turno no encontrado');

      const existingService = data.services.find(
        (s) => s.id === existing.serviceId
      );
      const nextService = data.services.find((s) => s.id === input.serviceId);
      if (!nextService) throw new Error('El servicio seleccionado no existe');

      if (
        !isAdmin(user) &&
        ((existingService && !canAccessRubro(user, existingService.category)) ||
          !canAccessRubro(user, nextService.category))
      ) {
        throw new Error('No tenés permisos para editar turnos fuera de tu rubro');
      }

      const deposit = Math.max(0, input.deposit ?? 0);
      const depositMethod =
        deposit > 0 ? (input.depositMethod ?? 'Transferencia') : null;

      const updated: Appointment = {
        ...existing,
        id,
        clientId: input.clientId,
        serviceId: input.serviceId,
        price: input.price,
        deposit,
        depositMethod,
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

      const existingDepositTx = data.transactions.find(
        (tx) => tx.appointmentId === id && tx.concept.startsWith('Seña · ')
      );
      if (deposit > 0 && depositMethod) {
        const client = data.clients.find((c) => c.id === input.clientId);
        const concept = `Seña · ${nextService.name} — ${client?.name ?? 'Clienta'}`;
        const category =
          (nextService.category as TransactionCategory) ?? 'Manicura';
        if (existingDepositTx) {
          data.transactions = data.transactions.map((tx) =>
            tx.id === existingDepositTx.id
              ? { ...tx, concept, amount: deposit, method: depositMethod, category }
              : tx
          );
        } else {
          const newDepositTx: Transaction = {
            id: generateId('tx'),
            type: 'Ingreso',
            concept,
            amount: deposit,
            date: getTodayISO(),
            method: depositMethod,
            category,
            appointmentId: id,
          };
          data.transactions = [newDepositTx, ...data.transactions];
        }
      } else if (existingDepositTx) {
        data.transactions = data.transactions.filter(
          (tx) => tx.id !== existingDepositTx.id
        );
      }

      writeLocalSnapshot(data);
      return updated;
    },

    async updateAppointmentStatus(id, status) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.appointments.find((apt) => apt.id === id);
      if (!existing) throw new Error('Turno no encontrado');

      const service = data.services.find((s) => s.id === existing.serviceId);
      if (!isAdmin(user) && (!service || !canAccessRubro(user, service.category))) {
        throw new Error('No tenés permisos para modificar turnos fuera de tu rubro');
      }

      const updated: Appointment = { ...existing, status };
      data.appointments = data.appointments.map((apt) =>
        apt.id === id ? updated : apt
      );
      writeLocalSnapshot(data);
      return updated;
    },

    async checkoutAppointment(id, input) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.appointments.find((apt) => apt.id === id);
      if (!existing) throw new Error('Turno no encontrado');

      const client =
        data.clients.find((c) => c.id === existing.clientId) ?? null;
      const service =
        data.services.find((s) => s.id === existing.serviceId) ?? null;

      if (!isAdmin(user) && (!service || !canAccessRubro(user, service.category))) {
        throw new Error('No tenés permisos para cobrar turnos fuera de tu rubro');
      }

      const depositPaid = Math.max(0, existing.deposit ?? 0);
      const balancePaidNow = Math.max(0, input.amount);
      const totalFinalPrice = depositPaid + balancePaidNow;

      const updatedApt: Appointment = {
        ...existing,
        status: 'Completado',
        price: totalFinalPrice,
      };

      const transaction: Transaction | null =
        balancePaidNow > 0
          ? {
              id: generateId('tx'),
              type: 'Ingreso',
              concept:
                depositPaid > 0
                  ? `Saldo · ${service?.name ?? 'Servicio'} — ${client?.name ?? 'Clienta'}`
                  : `${service?.name ?? 'Servicio'} — ${client?.name ?? 'Clienta'}`,
              amount: balancePaidNow,
              date: getTodayISO(),
              method: input.method,
              category:
                (service?.category as TransactionCategory) ?? 'Manicura',
              appointmentId: id,
            }
          : null;

      let updatedClient: Client | null = null;
      data.clients = data.clients.map((c) => {
        if (c.id === existing.clientId) {
          updatedClient = {
            ...c,
            visits: (c.visits || 0) + 1,
            totalSpent: (c.totalSpent || 0) + totalFinalPrice,
          };
          return updatedClient;
        }
        return c;
      });

      data.appointments = data.appointments.map((apt) =>
        apt.id === id ? updatedApt : apt
      );
      if (transaction) {
        data.transactions = [transaction, ...data.transactions];
      }
      writeLocalSnapshot(data);

      return {
        appointment: updatedApt,
        transaction,
        client: updatedClient,
      };
    },

    async deleteAppointment(id) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.appointments.find((apt) => apt.id === id);
      if (!existing) return;

      const service = data.services.find((s) => s.id === existing.serviceId);
      if (!isAdmin(user) && (!service || !canAccessRubro(user, service.category))) {
        throw new Error('No tenés permisos para eliminar turnos fuera de tu rubro');
      }

      data.appointments = data.appointments.filter((apt) => apt.id !== id);
      writeLocalSnapshot(data);
    },

    async createService(input) {
      const user = requireLocalUser();
      if (!canAccessRubro(user, input.category)) {
        throw new Error(
          `No tenés permisos para crear servicios en ${input.category}`
        );
      }

      const data = readRawLocalSnapshot();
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
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.services.find((srv) => srv.id === id);
      if (!existing) throw new Error('Servicio no encontrado');

      if (
        !canAccessRubro(user, existing.category) ||
        !canAccessRubro(user, input.category)
      ) {
        throw new Error('No tenés permisos para editar servicios fuera de tu rubro');
      }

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
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = data.services.find((srv) => srv.id === id);
      if (!existing) return;
      if (!canAccessRubro(user, existing.category)) {
        throw new Error('No tenés permisos para eliminar servicios fuera de tu rubro');
      }
      data.services = data.services.filter((srv) => srv.id !== id);
      writeLocalSnapshot(data);
    },

    async createClient(input) {
      requireLocalUser();
      const data = readRawLocalSnapshot();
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
      requireLocalUser();
      const data = readRawLocalSnapshot();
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
      requireLocalAdmin();
      const data = readRawLocalSnapshot();
      data.clients = data.clients.filter((cli) => cli.id !== id);
      writeLocalSnapshot(data);
    },

    async createTransaction(input) {
      requireLocalAdmin();
      const resolvedCategory: TransactionCategory =
        input.category ?? (input.type === 'Ingreso' ? 'Otros' : 'Egreso');

      const data = readRawLocalSnapshot();
      const created: Transaction = {
        id: generateId('tx'),
        type: input.type,
        concept: input.concept,
        amount: input.amount,
        date: input.date,
        method: input.method,
        category: resolvedCategory,
        appointmentId: null,
      };
      data.transactions = [created, ...data.transactions];
      writeLocalSnapshot(data);
      return created;
    },

    async deleteTransaction(id) {
      requireLocalAdmin();
      const data = readRawLocalSnapshot();
      data.transactions = data.transactions.filter((tx) => tx.id !== id);
      writeLocalSnapshot(data);
    },

    async updateSchedule(input) {
      requireLocalAdmin();
      const data = readRawLocalSnapshot();
      const normalized = normalizeWeeklySchedule(input);
      data.schedule = normalized;
      writeLocalSnapshot(data);
      return normalized;
    },

    async createBlockedDate(input) {
      const user = requireLocalUser();
      let targetProfessional = input.professional?.trim() || null;

      if (!isAdmin(user)) {
        if (
          !targetProfessional ||
          targetProfessional.toLowerCase() !==
            user.displayName.trim().toLowerCase()
        ) {
          throw new Error(
            'Solo los administradores pueden bloquear todo el salón o días de otras profesionales.'
          );
        }
        targetProfessional = user.displayName;
      }

      const data = readRawLocalSnapshot();
      const existing = (data.blockedDates ?? []).find((b) => {
        if (b.date !== input.date) return false;
        if (!targetProfessional) return !b.professional;
        return (
          Boolean(b.professional) &&
          b.professional!.trim().toLowerCase() ===
            targetProfessional.toLowerCase()
        );
      });

      if (existing) {
        throw new Error(
          targetProfessional
            ? `${targetProfessional} ya tiene ese día marcado como libre/bloqueado.`
            : 'Ese día ya está bloqueado para todo el salón.'
        );
      }

      const created: BlockedDate = {
        id: generateId('blk'),
        date: input.date,
        professional: targetProfessional,
        reason: (input.reason ?? '').trim(),
      };
      data.blockedDates = [...(data.blockedDates ?? []), created].toSorted(
        (a, b) => a.date.localeCompare(b.date)
      );
      writeLocalSnapshot(data);
      return created;
    },

    async deleteBlockedDate(id) {
      const user = requireLocalUser();
      const data = readRawLocalSnapshot();
      const existing = (data.blockedDates ?? []).find((b) => b.id === id);
      if (!existing) return;
      if (!canManageBlockedDate(user, existing)) {
        throw new Error(
          'No tenés permisos para eliminar este bloqueo de fecha.'
        );
      }
      data.blockedDates = (data.blockedDates ?? []).filter((b) => b.id !== id);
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
    async getCurrentUser() {
      const res = await apiRequest<{ data: StudioUser | null }>('/api/auth/me', {
        cache: 'no-store',
      });
      return res.data;
    },

    async login(input) {
      const res = await apiRequest<{
        data: StudioUser;
        snapshot?: StudioSnapshot;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const snapshot =
        res.snapshot ??
        (
          await apiRequest<{ data: StudioSnapshot }>('/api/studio', {
            cache: 'no-store',
          })
        ).data;
      return { user: res.data, snapshot };
    },

    async logout() {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    },

    async loadSnapshot() {
      const res = await apiRequest<{ data: StudioSnapshot }>('/api/studio', {
        cache: 'no-store',
      });
      return res.data;
    },

    async createUser(input) {
      const res = await apiRequest<{ data: StudioUser }>('/api/users', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res.data;
    },

    async updateUser(id, input) {
      const res = await apiRequest<{ data: StudioUser }>(
        `/api/users/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async deleteUser(id) {
      await apiRequest(`/api/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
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

    async updateSchedule(input) {
      const res = await apiRequest<{ data: WeeklyScheduleConfig }>(
        '/api/schedule',
        {
          method: 'PATCH',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async createBlockedDate(input) {
      const res = await apiRequest<{ data: BlockedDate }>(
        '/api/blocked-dates',
        {
          method: 'POST',
          body: JSON.stringify(input),
        }
      );
      return res.data;
    },

    async deleteBlockedDate(id) {
      await apiRequest(`/api/blocked-dates/${encodeURIComponent(id)}`, {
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
