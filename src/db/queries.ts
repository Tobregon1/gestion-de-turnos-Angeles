import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  like,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { getDb } from '@/db';
import {
  appointments,
  blockedDates,
  clients,
  scheduleSettings,
  services,
  transactions,
  users,
} from '@/db/schema';
import {
  hashPasswordServer,
  verifyPasswordServer,
} from '@/lib/auth-server';
import {
  DEFAULT_WEEKLY_SCHEDULE,
  generateBookingCode,
  intervalsOverlap,
  normalizePhoneDigits,
  normalizeWeeklySchedule,
  phonesMatch,
  timeToMinutes,
  validateSlotAgainstSchedule,
} from '@/lib/availability';
import { generateId, getTodayISO } from '@/lib/formatters';
import { filterSnapshotForUser, getRoleRubros } from '@/lib/permissions';
import { DEFAULT_PROFESSIONALS, DEFAULT_STAFF } from '@/lib/seed-data';
import type {
  AppointmentFormInput,
  BlockedDateFormInput,
  CheckoutFormInput,
  ClientFormInput,
  CreateUserFormInput,
  PublicBookingCreateInput,
  PublicBookingLookupInput,
  PublicBookingRequestInput,
  ServiceFormInput,
  TransactionFormInput,
  UpdateUserFormInput,
  WeeklyScheduleInput,
} from '@/lib/validators';
import type {
  Appointment,
  AppointmentSource,
  AppointmentStatus,
  BlockedDate,
  CheckoutResult,
  Client,
  PaymentMethod,
  PublicBookingCatalog,
  PublicBookingRecord,
  PublicBookingResult,
  Service,
  ServiceCategory,
  StaffMember,
  StudioSnapshot,
  StudioUser,
  Transaction,
  TransactionCategory,
  TransactionType,
  UserRole,
  WeeklyScheduleConfig,
} from '@/types/studio';

export class DomainError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'DomainError';
    this.status = status;
  }
}

const PUBLIC_USER_COLUMNS = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  role: users.role,
  active: users.active,
  createdAt: users.createdAt,
};

const STAFF_USER_COLUMNS = {
  id: users.id,
  displayName: users.displayName,
  role: users.role,
  active: users.active,
};

type PublicUserRow = Pick<
  typeof users.$inferSelect,
  'id' | 'username' | 'displayName' | 'role' | 'active' | 'createdAt'
>;

type StaffUserRow = Pick<
  typeof users.$inferSelect,
  'id' | 'displayName' | 'role' | 'active'
>;

function mapUser(row: PublicUserRow): StudioUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role: row.role as UserRole,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapStaff(row: StaffUserRow): StaffMember {
  return {
    id: row.id,
    displayName: row.displayName,
    role: row.role as UserRole,
    active: row.active,
  };
}

function mapService(row: typeof services.$inferSelect): Service {
  return {
    id: row.id,
    name: row.name,
    category: row.category as ServiceCategory,
    price: row.price,
    duration: row.duration,
    desc: row.desc,
  };
}

function mapClient(row: typeof clients.$inferSelect): Client {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    instagram: row.instagram,
    notes: row.notes,
    visits: row.visits,
    totalSpent: row.totalSpent,
  };
}

function mapAppointment(row: typeof appointments.$inferSelect): Appointment {
  return {
    id: row.id,
    clientId: row.clientId ?? '',
    serviceId: row.serviceId ?? '',
    price: row.price,
    deposit: row.deposit ?? 0,
    depositMethod: (row.depositMethod as PaymentMethod | null) ?? null,
    duration: row.duration,
    date: row.date,
    time: row.time,
    professional: row.professional,
    status: row.status as AppointmentStatus,
    notes: row.notes,
    source: (row.source as AppointmentSource) ?? 'salon',
    bookingCode: row.bookingCode ?? null,
  };
}

function mapTransaction(row: typeof transactions.$inferSelect): Transaction {
  return {
    id: row.id,
    type: row.type as TransactionType,
    concept: row.concept,
    amount: row.amount,
    date: row.date,
    method: row.method as PaymentMethod,
    category: row.category as TransactionCategory,
    appointmentId: row.appointmentId,
  };
}

function mapBlockedDate(row: typeof blockedDates.$inferSelect): BlockedDate {
  return {
    id: row.id,
    date: row.date,
    professional: row.professional ?? null,
    reason: row.reason,
  };
}

function mapScheduleRow(
  row?: typeof scheduleSettings.$inferSelect
): WeeklyScheduleConfig {
  if (!row) return normalizeWeeklySchedule(DEFAULT_WEEKLY_SCHEDULE);
  return normalizeWeeklySchedule({
    minSlotMinutes: row.minSlotMinutes,
    days: row.days,
  });
}

export async function fetchAllUsers(): Promise<StudioUser[]> {
  const db = getDb();
  const rows = await db
    .select(PUBLIC_USER_COLUMNS)
    .from(users)
    .orderBy(asc(users.role), asc(users.displayName));
  return rows.map(mapUser);
}

export async function fetchUserById(id: string): Promise<StudioUser | null> {
  const db = getDb();
  const [row] = await db
    .select(PUBLIC_USER_COLUMNS)
    .from(users)
    .where(eq(users.id, id));
  return row ? mapUser(row) : null;
}

export async function authenticateUserRecord(
  username: string,
  password: string
): Promise<StudioUser> {
  const db = getDb();
  const normalizedUsername = username.trim().toLowerCase();
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.username, normalizedUsername));

  if (!row) {
    throw new DomainError('Usuario o contraseña incorrectos', 401);
  }

  const valid = await verifyPasswordServer(password, row.passwordHash);
  if (!valid) {
    throw new DomainError('Usuario o contraseña incorrectos', 401);
  }

  if (!row.active) {
    throw new DomainError(
      'Tu usuario está desactivado. Contactá a un administrador.',
      403
    );
  }

  return mapUser(row);
}

export async function createUserRecord(
  input: CreateUserFormInput
): Promise<StudioUser> {
  const db = getDb();
  const normalizedUsername = input.username.trim().toLowerCase();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, normalizedUsername));

  if (existing) {
    throw new DomainError(
      `El usuario "@${normalizedUsername}" ya existe`,
      409
    );
  }

  const passwordHash = await hashPasswordServer(input.password);
  const [inserted] = await db
    .insert(users)
    .values({
      id: generateId('usr'),
      username: normalizedUsername,
      displayName: input.displayName.trim(),
      passwordHash,
      role: input.role,
      active: input.active,
    })
    .returning();

  return mapUser(inserted);
}

export async function updateUserRecord(
  id: string,
  input: UpdateUserFormInput,
  actorId: string
): Promise<StudioUser | null> {
  const db = getDb();
  const normalizedUsername = input.username.trim().toLowerCase();

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.id, id));
    if (!existing) return null;

    if (id === actorId && (!input.active || input.role !== 'admin')) {
      throw new DomainError(
        'No podés quitarte permisos de Admin ni desactivar tu propia cuenta.',
        400
      );
    }

    const wasActiveAdmin = existing.role === 'admin' && existing.active;
    const willBeActiveAdmin = input.role === 'admin' && input.active;
    if (wasActiveAdmin && !willBeActiveAdmin) {
      const otherAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            eq(users.active, true),
            ne(users.id, id)
          )
        );
      if (otherAdmins.length === 0) {
        throw new DomainError(
          'Debe quedar al menos una cuenta Admin activa en el sistema.',
          400
        );
      }
    }

    const [conflict] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, normalizedUsername), ne(users.id, id)));

    if (conflict) {
      throw new DomainError(
        `El usuario "@${normalizedUsername}" ya está en uso`,
        409
      );
    }

    const nextPasswordHash =
      input.password && input.password.length > 0
        ? await hashPasswordServer(input.password)
        : existing.passwordHash;

    const [updated] = await tx
      .update(users)
      .set({
        username: normalizedUsername,
        displayName: input.displayName.trim(),
        passwordHash: nextPasswordHash,
        role: input.role,
        active: input.active,
      })
      .where(eq(users.id, id))
      .returning();

    return updated ? mapUser(updated) : null;
  });
}

export async function deleteUserRecord(
  id: string,
  actorId: string
): Promise<boolean> {
  const db = getDb();

  if (id === actorId) {
    throw new DomainError('No podés eliminar tu propia cuenta activa.', 400);
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(users).where(eq(users.id, id));
    if (!existing) return false;

    if (existing.role === 'admin' && existing.active) {
      const otherAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            eq(users.active, true),
            ne(users.id, id)
          )
        );
      if (otherAdmins.length === 0) {
        throw new DomainError(
          'Debe quedar al menos una cuenta Admin activa en el sistema.',
          400
        );
      }
    }

    const deleted = await tx
      .delete(users)
      .where(eq(users.id, id))
      .returning({ id: users.id });
    return deleted.length > 0;
  });
}

async function buildStudioSnapshotFromDb(
  includeTransactions: boolean
): Promise<StudioSnapshot> {
  const db = getDb();

  const [
    userRows,
    serviceRows,
    clientRows,
    appointmentRows,
    transactionRows,
    scheduleRows,
    blockedRows,
  ] = await Promise.all([
    db
      .select(PUBLIC_USER_COLUMNS)
      .from(users)
      .orderBy(asc(users.role), asc(users.displayName)),
    db
      .select()
      .from(services)
      .orderBy(asc(services.category), asc(services.name)),
    db.select().from(clients).orderBy(desc(clients.createdAt)),
    db
      .select()
      .from(appointments)
      .orderBy(asc(appointments.date), asc(appointments.time)),
    includeTransactions
      ? db
          .select()
          .from(transactions)
          .orderBy(desc(transactions.date), desc(transactions.createdAt))
      : Promise.resolve([]),
    db
      .select()
      .from(scheduleSettings)
      .where(eq(scheduleSettings.id, 'salon')),
    db
      .select()
      .from(blockedDates)
      .orderBy(asc(blockedDates.date), asc(blockedDates.createdAt)),
  ]);

  const mappedUsers = userRows.map(mapUser);
  const staff: StaffMember[] =
    userRows.length > 0 ? userRows.map(mapStaff) : [...DEFAULT_STAFF];
  const activeProfessionals = staff
    .filter((m) => m.active && m.role !== 'admin')
    .map((m) => m.displayName);

  return {
    professionals:
      activeProfessionals.length > 0
        ? activeProfessionals
        : [...DEFAULT_PROFESSIONALS],
    staff,
    users: mappedUsers,
    services: serviceRows.map(mapService),
    clients: clientRows.map(mapClient),
    appointments: appointmentRows.map(mapAppointment),
    transactions: transactionRows.map(mapTransaction),
    schedule: mapScheduleRow(scheduleRows[0]),
    blockedDates: blockedRows.map(mapBlockedDate),
  };
}

export async function fetchStudioSnapshot(
  currentUser?: StudioUser
): Promise<StudioSnapshot> {
  const includeTransactions = !currentUser || currentUser.role === 'admin';
  const fullSnapshot = await buildStudioSnapshotFromDb(includeTransactions);

  return currentUser
    ? filterSnapshotForUser(fullSnapshot, currentUser)
    : fullSnapshot;
}

/**
 * Carga usuario autenticado + snapshot inicial en un ÚNICO round-trip paralelo a Supabase.
 * Evita las 2 consultas secuenciales (getSessionUser -> fetchStudioSnapshot) en SSR.
 */
export async function fetchAuthenticatedStudioState(
  userId: string,
  hintedRole: UserRole
): Promise<{ user: StudioUser; snapshot: StudioSnapshot } | null> {
  const wantTransactions = hintedRole === 'admin';
  const fullSnapshot = await buildStudioSnapshotFromDb(wantTransactions);

  const user = fullSnapshot.users?.find((u) => u.id === userId && u.active);
  if (!user) return null;

  // Caso raro: promovido a admin luego de emitirse la cookie
  if (user.role === 'admin' && !wantTransactions) {
    const db = getDb();
    const txRows = await db
      .select()
      .from(transactions)
      .orderBy(desc(transactions.date), desc(transactions.createdAt));
    fullSnapshot.transactions = txRows.map(mapTransaction);
  }

  return {
    user,
    snapshot: filterSnapshotForUser(fullSnapshot, user),
  };
}

export async function fetchServiceById(id: string): Promise<Service | null> {
  const db = getDb();
  const [row] = await db.select().from(services).where(eq(services.id, id));
  return row ? mapService(row) : null;
}

export async function fetchAppointmentById(
  id: string
): Promise<Appointment | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(appointments)
    .where(eq(appointments.id, id));
  return row ? mapAppointment(row) : null;
}

export async function fetchTransactionById(
  id: string
): Promise<Transaction | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(transactions)
    .where(eq(transactions.id, id));
  return row ? mapTransaction(row) : null;
}

export async function createServiceRecord(
  input: ServiceFormInput
): Promise<Service> {
  const db = getDb();
  const [inserted] = await db
    .insert(services)
    .values({
      id: generateId('srv'),
      name: input.name,
      category: input.category,
      price: input.price,
      duration: input.duration,
      desc: input.desc ?? '',
    })
    .returning();

  return mapService(inserted);
}

export async function updateServiceRecord(
  id: string,
  input: ServiceFormInput
): Promise<Service | null> {
  const db = getDb();
  const [updated] = await db
    .update(services)
    .set({
      name: input.name,
      category: input.category,
      price: input.price,
      duration: input.duration,
      desc: input.desc ?? '',
    })
    .where(eq(services.id, id))
    .returning();

  return updated ? mapService(updated) : null;
}

export async function deleteServiceRecord(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(services)
    .where(eq(services.id, id))
    .returning({ id: services.id });
  return deleted.length > 0;
}

export async function createClientRecord(
  input: ClientFormInput
): Promise<Client> {
  const db = getDb();
  const [inserted] = await db
    .insert(clients)
    .values({
      id: generateId('cli'),
      name: input.name,
      phone: input.phone,
      instagram: input.instagram ?? '',
      notes: input.notes ?? '',
      visits: 0,
      totalSpent: 0,
    })
    .returning();

  return mapClient(inserted);
}

export async function updateClientRecord(
  id: string,
  input: ClientFormInput
): Promise<Client | null> {
  const db = getDb();
  const [updated] = await db
    .update(clients)
    .set({
      name: input.name,
      phone: input.phone,
      instagram: input.instagram ?? '',
      notes: input.notes ?? '',
    })
    .where(eq(clients.id, id))
    .returning();

  return updated ? mapClient(updated) : null;
}

export async function deleteClientRecord(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(clients)
    .where(eq(clients.id, id))
    .returning({ id: clients.id });
  return deleted.length > 0;
}

export async function createAppointmentRecord(
  input: AppointmentFormInput
): Promise<Appointment> {
  const db = getDb();
  const deposit = Math.max(0, input.deposit ?? 0);
  const depositMethod: PaymentMethod | null =
    deposit > 0 ? (input.depositMethod ?? 'Transferencia') : null;

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(appointments)
      .values({
        id: generateId('apt'),
        clientId: input.clientId || null,
        serviceId: input.serviceId || null,
        price: input.price,
        deposit,
        depositMethod,
        duration: input.duration,
        date: input.date,
        time: input.time,
        professional: input.professional,
        status: input.status,
        notes: input.notes ?? '',
      })
      .returning();

    if (deposit > 0 && depositMethod) {
      const clientRows = inserted.clientId
        ? await tx
            .select()
            .from(clients)
            .where(eq(clients.id, inserted.clientId))
        : [];
      const serviceRows = inserted.serviceId
        ? await tx
            .select()
            .from(services)
            .where(eq(services.id, inserted.serviceId))
        : [];

      const serviceName = serviceRows[0]?.name ?? 'Servicio';
      const clientName = clientRows[0]?.name ?? 'Clienta';
      const category =
        (serviceRows[0]?.category as TransactionCategory) ?? 'Manicura';

      await tx.insert(transactions).values({
        id: generateId('tx'),
        type: 'Ingreso',
        concept: `Seña · ${serviceName} — ${clientName}`,
        amount: deposit,
        date: getTodayISO(),
        method: depositMethod,
        category,
        appointmentId: inserted.id,
      });
    }

    return mapAppointment(inserted);
  });
}

export async function updateAppointmentRecord(
  id: string,
  input: AppointmentFormInput
): Promise<Appointment | null> {
  const db = getDb();
  const deposit = Math.max(0, input.deposit ?? 0);
  const depositMethod: PaymentMethod | null =
    deposit > 0 ? (input.depositMethod ?? 'Transferencia') : null;

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(appointments)
      .set({
        clientId: input.clientId || null,
        serviceId: input.serviceId || null,
        price: input.price,
        deposit,
        depositMethod,
        duration: input.duration,
        date: input.date,
        time: input.time,
        professional: input.professional,
        status: input.status,
        notes: input.notes ?? '',
      })
      .where(eq(appointments.id, id))
      .returning();

    if (!updated) return null;

    const existingDepositTxs = await tx
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.appointmentId, id),
          like(transactions.concept, 'Seña · %')
        )
      );
    const existingDepositTx = existingDepositTxs[0] ?? null;

    if (deposit > 0 && depositMethod) {
      const clientRows = updated.clientId
        ? await tx
            .select()
            .from(clients)
            .where(eq(clients.id, updated.clientId))
        : [];
      const serviceRows = updated.serviceId
        ? await tx
            .select()
            .from(services)
            .where(eq(services.id, updated.serviceId))
        : [];

      const serviceName = serviceRows[0]?.name ?? 'Servicio';
      const clientName = clientRows[0]?.name ?? 'Clienta';
      const category =
        (serviceRows[0]?.category as TransactionCategory) ?? 'Manicura';
      const concept = `Seña · ${serviceName} — ${clientName}`;

      if (existingDepositTx) {
        await tx
          .update(transactions)
          .set({
            concept,
            amount: deposit,
            method: depositMethod,
            category,
          })
          .where(eq(transactions.id, existingDepositTx.id));
      } else {
        await tx.insert(transactions).values({
          id: generateId('tx'),
          type: 'Ingreso',
          concept,
          amount: deposit,
          date: getTodayISO(),
          method: depositMethod,
          category,
          appointmentId: id,
        });
      }
    } else if (existingDepositTx) {
      await tx
        .delete(transactions)
        .where(eq(transactions.id, existingDepositTx.id));
    }

    return mapAppointment(updated);
  });
}

export async function patchAppointmentStatusRecord(
  id: string,
  status: AppointmentStatus
): Promise<Appointment | null> {
  const db = getDb();
  const [updated] = await db
    .update(appointments)
    .set({ status })
    .where(eq(appointments.id, id))
    .returning();

  return updated ? mapAppointment(updated) : null;
}

export async function deleteAppointmentRecord(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(appointments)
    .where(eq(appointments.id, id))
    .returning({ id: appointments.id });
  return deleted.length > 0;
}

export async function checkoutAppointmentRecord(
  id: string,
  input: CheckoutFormInput
): Promise<CheckoutResult | null> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [aptRow] = await tx
      .select()
      .from(appointments)
      .where(eq(appointments.id, id));

    if (!aptRow) return null;

    const clientRows = aptRow.clientId
      ? await tx.select().from(clients).where(eq(clients.id, aptRow.clientId))
      : [];
    const serviceRows = aptRow.serviceId
      ? await tx.select().from(services).where(eq(services.id, aptRow.serviceId))
      : [];

    const clientRow = clientRows[0] ?? null;
    const serviceRow = serviceRows[0] ?? null;
    const depositPaid = Math.max(0, aptRow.deposit ?? 0);
    const balancePaidNow = Math.max(0, input.amount);
    const totalFinalPrice = depositPaid + balancePaidNow;

    const [updatedApt] = await tx
      .update(appointments)
      .set({
        status: 'Completado',
        price: totalFinalPrice,
      })
      .where(eq(appointments.id, id))
      .returning();

    const serviceName = serviceRow?.name ?? 'Servicio';
    const clientName = clientRow?.name ?? 'Clienta';
    const category =
      (serviceRow?.category as TransactionCategory) ?? 'Manicura';

    let createdTx: Transaction | null = null;
    if (balancePaidNow > 0) {
      const concept =
        depositPaid > 0
          ? `Saldo · ${serviceName} — ${clientName}`
          : `${serviceName} — ${clientName}`;
      const [insertedTx] = await tx
        .insert(transactions)
        .values({
          id: generateId('tx'),
          type: 'Ingreso',
          concept,
          amount: balancePaidNow,
          date: getTodayISO(),
          method: input.method,
          category,
          appointmentId: id,
        })
        .returning();
      createdTx = mapTransaction(insertedTx);
    }

    let updatedClient: Client | null = null;
    if (aptRow.clientId) {
      const [cli] = await tx
        .update(clients)
        .set({
          visits: sql`${clients.visits} + 1`,
          totalSpent: sql`${clients.totalSpent} + ${totalFinalPrice}`,
        })
        .where(eq(clients.id, aptRow.clientId))
        .returning();

      if (cli) {
        updatedClient = mapClient(cli);
      }
    }

    return {
      appointment: mapAppointment(updatedApt),
      transaction: createdTx,
      client: updatedClient,
    };
  });
}

export async function createTransactionRecord(
  input: TransactionFormInput
): Promise<Transaction> {
  const db = getDb();
  const resolvedCategory: TransactionCategory =
    input.category ?? (input.type === 'Ingreso' ? 'Otros' : 'Egreso');

  const [inserted] = await db
    .insert(transactions)
    .values({
      id: generateId('tx'),
      type: input.type,
      concept: input.concept,
      amount: input.amount,
      date: input.date,
      method: input.method,
      category: resolvedCategory,
      appointmentId: null,
    })
    .returning();

  return mapTransaction(inserted);
}

export async function deleteTransactionRecord(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(transactions)
    .where(eq(transactions.id, id))
    .returning({ id: transactions.id });
  return deleted.length > 0;
}

// ============================================================================
// Horarios de atención y días bloqueados / feriados
// ============================================================================

export async function fetchScheduleSettingsRecord(): Promise<WeeklyScheduleConfig> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(scheduleSettings)
    .where(eq(scheduleSettings.id, 'salon'));
  return mapScheduleRow(row);
}

export async function upsertScheduleSettingsRecord(
  input: WeeklyScheduleInput
): Promise<WeeklyScheduleConfig> {
  const db = getDb();
  const normalized = normalizeWeeklySchedule(input);

  const [saved] = await db
    .insert(scheduleSettings)
    .values({
      id: 'salon',
      minSlotMinutes: normalized.minSlotMinutes,
      days: normalized.days,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: scheduleSettings.id,
      set: {
        minSlotMinutes: normalized.minSlotMinutes,
        days: normalized.days,
        updatedAt: new Date(),
      },
    })
    .returning();

  return mapScheduleRow(saved);
}

export async function fetchBlockedDatesRecords(
  fromDate?: string
): Promise<BlockedDate[]> {
  const db = getDb();
  const rows = fromDate
    ? await db
        .select()
        .from(blockedDates)
        .where(gte(blockedDates.date, fromDate))
        .orderBy(asc(blockedDates.date), asc(blockedDates.createdAt))
    : await db
        .select()
        .from(blockedDates)
        .orderBy(asc(blockedDates.date), asc(blockedDates.createdAt));

  return rows.map(mapBlockedDate);
}

export async function fetchBlockedDateById(
  id: string
): Promise<BlockedDate | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(blockedDates)
    .where(eq(blockedDates.id, id));
  return row ? mapBlockedDate(row) : null;
}

export async function createBlockedDateRecord(
  input: BlockedDateFormInput
): Promise<BlockedDate> {
  const db = getDb();
  const normalizedProf = input.professional?.trim() || null;

  return db.transaction(async (tx) => {
    const existingForDate = await tx
      .select()
      .from(blockedDates)
      .where(eq(blockedDates.date, input.date));

    const duplicate = existingForDate.find((row) => {
      if (!normalizedProf) return !row.professional;
      return (
        Boolean(row.professional) &&
        row.professional!.trim().toLowerCase() === normalizedProf.toLowerCase()
      );
    });

    if (duplicate) {
      throw new DomainError(
        normalizedProf
          ? `${normalizedProf} ya tiene ese día marcado como libre/bloqueado.`
          : 'Ese día ya está bloqueado para todo el salón.',
        409
      );
    }

    const [inserted] = await tx
      .insert(blockedDates)
      .values({
        id: generateId('blk'),
        date: input.date,
        professional: normalizedProf,
        reason: (input.reason ?? '').trim(),
      })
      .returning();

    return mapBlockedDate(inserted);
  });
}

export async function deleteBlockedDateRecord(id: string): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(blockedDates)
    .where(eq(blockedDates.id, id))
    .returning({ id: blockedDates.id });
  return deleted.length > 0;
}

// ============================================================================
// Portal público de autogestión de turnos (/reservar)
// ============================================================================

export async function fetchPublicBookingCatalog(): Promise<PublicBookingCatalog> {
  const db = getDb();
  const today = getTodayISO();

  const [serviceRows, userRows, busyRows, scheduleRows, blockedRows] =
    await Promise.all([
      db
        .select()
        .from(services)
        .orderBy(asc(services.category), asc(services.name)),
      db
        .select(STAFF_USER_COLUMNS)
        .from(users)
        .where(eq(users.active, true))
        .orderBy(asc(users.displayName)),
      db
        .select({
          date: appointments.date,
          time: appointments.time,
          duration: appointments.duration,
          professional: appointments.professional,
        })
        .from(appointments)
        .where(
          and(
            gte(appointments.date, today),
            ne(appointments.status, 'Cancelado'),
            ne(appointments.status, 'No asistió')
          )
        ),
      db
        .select()
        .from(scheduleSettings)
        .where(eq(scheduleSettings.id, 'salon')),
      db
        .select()
        .from(blockedDates)
        .where(gte(blockedDates.date, today))
        .orderBy(asc(blockedDates.date), asc(blockedDates.createdAt)),
    ]);

  const activeStaff = userRows.map(mapStaff);
  const specialists = activeStaff.filter((m) => m.role !== 'admin');

  return {
    services: serviceRows.map(mapService),
    staff: specialists.length > 0 ? specialists : activeStaff,
    busySlots: busyRows,
    schedule: mapScheduleRow(scheduleRows[0]),
    blockedDates: blockedRows.map(mapBlockedDate),
  };
}

export async function createPublicBookingBatchRecord(
  input: PublicBookingRequestInput
): Promise<PublicBookingResult> {
  const db = getDb();
  const today = getTodayISO();

  if (input.date < today) {
    throw new DomainError(
      'No se pueden solicitar turnos en fechas pasadas.',
      400
    );
  }

  const rawItems =
    'items' in input
      ? input.items
      : [
          {
            serviceId: input.serviceId,
            professional: input.professional,
            time: input.time,
          },
        ];

  return db.transaction(async (tx) => {
    const requestedServiceIds = Array.from(
      new Set(rawItems.map((i) => i.serviceId))
    );
    const matchedServices =
      requestedServiceIds.length > 0
        ? await tx
            .select()
            .from(services)
            .where(inArray(services.id, requestedServiceIds))
        : [];
    const activeUsers = await tx
      .select(STAFF_USER_COLUMNS)
      .from(users)
      .where(eq(users.active, true));
    const dayAppointments = await tx
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.date, input.date),
          ne(appointments.status, 'Cancelado'),
          ne(appointments.status, 'No asistió')
        )
      );
    const [scheduleRow] = await tx
      .select()
      .from(scheduleSettings)
      .where(eq(scheduleSettings.id, 'salon'));
    const dayBlockedRows = await tx
      .select()
      .from(blockedDates)
      .where(eq(blockedDates.date, input.date));

    const schedule = mapScheduleRow(scheduleRow);
    const dayBlockedDates = dayBlockedRows.map(mapBlockedDate);
    const serviceMap = new Map(matchedServices.map((s) => [s.id, s]));

    // Resuelve y valida cada servicio + profesional
    const resolvedItems = rawItems
      .map((item) => {
        const serviceRow = serviceMap.get(item.serviceId);
        if (!serviceRow) {
          throw new DomainError(
            'Uno de los servicios seleccionados no está disponible.',
            404
          );
        }

        const serviceCategory = serviceRow.category as ServiceCategory;
        const matchedProf = activeUsers.find(
          (u) =>
            u.displayName.trim().toLowerCase() ===
              item.professional.trim().toLowerCase() &&
            getRoleRubros(u.role as UserRole).includes(serviceCategory)
        );

        if (!matchedProf) {
          throw new DomainError(
            `La profesional seleccionada no está disponible para ${serviceCategory}.`,
            400
          );
        }

        const scheduleCheck = validateSlotAgainstSchedule({
          dateISO: input.date,
          time: item.time,
          duration: serviceRow.duration,
          professional: matchedProf.displayName,
          schedule,
          blockedDates: dayBlockedDates,
        });

        if (!scheduleCheck.ok) {
          throw new DomainError(scheduleCheck.reason, 400);
        }

        return {
          serviceRow,
          serviceCategory,
          professionalName: matchedProf.displayName,
          time: item.time,
        };
      })
      .toSorted((a, b) => a.time.localeCompare(b.time));

    // Si son 2 servicios el mismo día, valida que no se superpongan entre sí para la clienta
    if (resolvedItems.length === 2) {
      const [first, second] = resolvedItems;
      if (
        intervalsOverlap(
          first.time,
          first.serviceRow.duration,
          second.time,
          second.serviceRow.duration
        )
      ) {
        throw new DomainError(
          'Los horarios elegidos para Manicura y Peluquería se superponen. Elegí horarios consecutivos o separados.',
          400
        );
      }
    }

    // Verifica disponibilidad atómica contra turnos existentes para cada profesional
    for (const item of resolvedItems) {
      const candStart = timeToMinutes(item.time);
      const candEnd = candStart + Math.max(15, item.serviceRow.duration);
      const targetProfLower = item.professionalName.trim().toLowerCase();

      const hasConflict = dayAppointments.some((apt) => {
        if (apt.professional.trim().toLowerCase() !== targetProfLower) {
          return false;
        }
        const aptStart = timeToMinutes(apt.time);
        const aptEnd = aptStart + Math.max(15, apt.duration);
        return candStart < aptEnd && aptStart < candEnd;
      });

      if (hasConflict) {
        throw new DomainError(
          `El horario de las ${item.time} para ${item.serviceCategory} acaba de ocuparse. Por favor elegí otro horario disponible.`,
          409
        );
      }
    }

    // Reutiliza clienta existente por teléfono (filtrado directo en SQL sin leer toda la tabla)
    const inputDigits = normalizePhoneDigits(input.phone);
    const candidateClients = inputDigits
      ? inputDigits.length >= 8
        ? await tx
            .select()
            .from(clients)
            .where(
              sql`RIGHT(REGEXP_REPLACE(${clients.phone}, '[^0-9]', '', 'g'), 8) = ${inputDigits.slice(-8)}`
            )
        : await tx
            .select()
            .from(clients)
            .where(
              sql`REGEXP_REPLACE(${clients.phone}, '[^0-9]', '', 'g') = ${inputDigits}`
            )
      : [];
    const existingClient = candidateClients.find((cli) =>
      phonesMatch(cli.phone, input.phone)
    );

    let clientId: string;
    let clientDisplayName: string;

    if (existingClient) {
      clientId = existingClient.id;
      clientDisplayName = existingClient.name;
      if (!existingClient.instagram && input.instagram.trim()) {
        await tx
          .update(clients)
          .set({ instagram: input.instagram.trim() })
          .where(eq(clients.id, existingClient.id));
      }
    } else {
      const [insertedClient] = await tx
        .insert(clients)
        .values({
          id: generateId('cli'),
          name: input.clientName.trim(),
          phone: input.phone.trim(),
          instagram: input.instagram.trim(),
          notes: '',
          visits: 0,
          totalSpent: 0,
        })
        .returning();
      clientId = insertedClient.id;
      clientDisplayName = insertedClient.name;
    }

    // Genera un código base único (ej. ANG-7K4M; si es combo: ANG-7K4M-1 y ANG-7K4M-2)
    let groupCode = generateBookingCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [collision] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          or(
            eq(appointments.bookingCode, groupCode),
            like(appointments.bookingCode, `${groupCode}-%`)
          )
        );
      if (!collision) break;
      groupCode = generateBookingCode();
    }

    const bookings: PublicBookingRecord[] = [];
    for (let index = 0; index < resolvedItems.length; index++) {
      const item = resolvedItems[index];
      const bookingCode =
        resolvedItems.length > 1 ? `${groupCode}-${index + 1}` : groupCode;

      const [created] = await tx
        .insert(appointments)
        .values({
          id: generateId('apt'),
          clientId,
          serviceId: item.serviceRow.id,
          price: item.serviceRow.price,
          duration: item.serviceRow.duration,
          date: input.date,
          time: item.time,
          professional: item.professionalName,
          status: 'Confirmado',
          notes: input.notes.trim(),
          source: 'web',
          bookingCode,
        })
        .returning();

      bookings.push({
        id: created.id,
        bookingCode,
        serviceName: item.serviceRow.name,
        serviceCategory: item.serviceCategory,
        professional: created.professional,
        date: created.date,
        time: created.time,
        duration: created.duration,
        price: created.price,
        status: created.status as AppointmentStatus,
        clientName: clientDisplayName,
        notes: created.notes,
      });
    }

    return { groupCode, bookings };
  });
}

export async function createPublicBookingRecord(
  input: PublicBookingCreateInput
): Promise<PublicBookingRecord> {
  const result = await createPublicBookingBatchRecord(input);
  return result.bookings[0];
}

export async function lookupPublicBookingsRecord(
  input: PublicBookingLookupInput
): Promise<PublicBookingRecord[]> {
  const db = getDb();
  const normalizedCode = input.bookingCode.trim().toUpperCase();

  const aptRows = await db
    .select()
    .from(appointments)
    .where(
      or(
        eq(appointments.bookingCode, normalizedCode),
        like(appointments.bookingCode, `${normalizedCode}-%`)
      )
    )
    .orderBy(asc(appointments.date), asc(appointments.time));

  if (aptRows.length === 0) {
    throw new DomainError(
      'No encontramos un turno con ese código y WhatsApp.',
      404
    );
  }

  const clientIds = Array.from(
    new Set(aptRows.map((r) => r.clientId).filter((v): v is string => Boolean(v)))
  );
  const serviceIds = Array.from(
    new Set(
      aptRows.map((r) => r.serviceId).filter((v): v is string => Boolean(v))
    )
  );

  const [matchedClients, matchedServices] = await Promise.all([
    clientIds.length > 0
      ? db.select().from(clients).where(inArray(clients.id, clientIds))
      : Promise.resolve([]),
    serviceIds.length > 0
      ? db.select().from(services).where(inArray(services.id, serviceIds))
      : Promise.resolve([]),
  ]);

  const clientMap = new Map(matchedClients.map((c) => [c.id, c]));
  const serviceMap = new Map(matchedServices.map((s) => [s.id, s]));

  const matched: PublicBookingRecord[] = [];
  for (const aptRow of aptRows) {
    if (!aptRow.clientId) continue;
    const clientRow = clientMap.get(aptRow.clientId);
    if (!clientRow || !phonesMatch(clientRow.phone, input.phone)) continue;
    const serviceRow = aptRow.serviceId
      ? serviceMap.get(aptRow.serviceId)
      : undefined;

    matched.push({
      id: aptRow.id,
      bookingCode: aptRow.bookingCode ?? normalizedCode,
      serviceName: serviceRow?.name ?? 'Servicio',
      serviceCategory: (serviceRow?.category as ServiceCategory) ?? 'Manicura',
      professional: aptRow.professional,
      date: aptRow.date,
      time: aptRow.time,
      duration: aptRow.duration,
      price: aptRow.price,
      status: aptRow.status as AppointmentStatus,
      clientName: clientRow.name,
      notes: aptRow.notes,
    });
  }

  if (matched.length === 0) {
    throw new DomainError(
      'No encontramos un turno con ese código y WhatsApp.',
      404
    );
  }

  return matched;
}

export async function lookupPublicBookingRecord(
  input: PublicBookingLookupInput
): Promise<PublicBookingRecord> {
  const records = await lookupPublicBookingsRecord(input);
  return records[0];
}

export async function cancelPublicBookingRecord(
  input: PublicBookingLookupInput
): Promise<PublicBookingRecord> {
  const db = getDb();
  const normalizedCode = input.bookingCode.trim().toUpperCase();

  return db.transaction(async (tx) => {
    const [aptRow] = await tx
      .select()
      .from(appointments)
      .where(eq(appointments.bookingCode, normalizedCode));

    if (!aptRow || !aptRow.clientId) {
      throw new DomainError(
        'No encontramos un turno con ese código y WhatsApp.',
        404
      );
    }

    const clientRows = await tx
      .select()
      .from(clients)
      .where(eq(clients.id, aptRow.clientId));
    const serviceRows = aptRow.serviceId
      ? await tx.select().from(services).where(eq(services.id, aptRow.serviceId))
      : [];

    const clientRow = clientRows[0];
    const serviceRow = serviceRows[0];

    if (!clientRow || !phonesMatch(clientRow.phone, input.phone)) {
      throw new DomainError(
        'No encontramos un turno con ese código y WhatsApp.',
        404
      );
    }

    if (aptRow.status === 'Completado') {
      throw new DomainError(
        'Este turno ya fue completado y no se puede cancelar.',
        400
      );
    }

    if (aptRow.status === 'Cancelado') {
      throw new DomainError('Este turno ya se encuentra cancelado.', 400);
    }

    if (aptRow.status === 'No asistió') {
      throw new DomainError(
        'Este turno fue marcado como No asistió y no se puede cancelar.',
        400
      );
    }

    const [updated] = await tx
      .update(appointments)
      .set({ status: 'Cancelado' })
      .where(eq(appointments.id, aptRow.id))
      .returning();

    return {
      id: updated.id,
      bookingCode: updated.bookingCode ?? normalizedCode,
      serviceName: serviceRow?.name ?? 'Servicio',
      serviceCategory: (serviceRow?.category as ServiceCategory) ?? 'Manicura',
      professional: updated.professional,
      date: updated.date,
      time: updated.time,
      duration: updated.duration,
      price: updated.price,
      status: updated.status as AppointmentStatus,
      clientName: clientRow.name,
      notes: updated.notes,
    };
  });
}
