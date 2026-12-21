import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  appointments,
  clients,
  services,
  transactions,
  users,
} from '@/db/schema';
import {
  hashPasswordServer,
  verifyPasswordServer,
} from '@/lib/auth-server';
import {
  generateBookingCode,
  phonesMatch,
  timeToMinutes,
} from '@/lib/availability';
import { generateId, getTodayISO } from '@/lib/formatters';
import { filterSnapshotForUser, getRoleRubros } from '@/lib/permissions';
import { DEFAULT_PROFESSIONALS, DEFAULT_STAFF } from '@/lib/seed-data';
import type {
  AppointmentFormInput,
  CheckoutFormInput,
  ClientFormInput,
  CreateUserFormInput,
  PublicBookingCreateInput,
  PublicBookingLookupInput,
  ServiceFormInput,
  TransactionFormInput,
  UpdateUserFormInput,
} from '@/lib/validators';
import type {
  Appointment,
  AppointmentSource,
  AppointmentStatus,
  CheckoutResult,
  Client,
  PaymentMethod,
  PublicBookingCatalog,
  PublicBookingRecord,
  Service,
  ServiceCategory,
  StaffMember,
  StudioSnapshot,
  StudioUser,
  Transaction,
  TransactionCategory,
  TransactionType,
  UserRole,
} from '@/types/studio';

export class DomainError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'DomainError';
    this.status = status;
  }
}

function mapUser(row: typeof users.$inferSelect): StudioUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role: row.role as UserRole,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapStaff(row: typeof users.$inferSelect): StaffMember {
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

export async function fetchAllUsers(): Promise<StudioUser[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(users)
    .orderBy(asc(users.role), asc(users.displayName));
  return rows.map(mapUser);
}

export async function fetchUserById(id: string): Promise<StudioUser | null> {
  const db = getDb();
  const [row] = await db.select().from(users).where(eq(users.id, id));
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
      'Tu usuario está desactivado. Contactá a una administradora.',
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

export async function fetchStudioSnapshot(
  currentUser?: StudioUser
): Promise<StudioSnapshot> {
  const db = getDb();

  const [userRows, serviceRows, clientRows, appointmentRows, transactionRows] =
    await Promise.all([
      db.select().from(users).orderBy(asc(users.role), asc(users.displayName)),
      db
        .select()
        .from(services)
        .orderBy(asc(services.category), asc(services.name)),
      db.select().from(clients).orderBy(desc(clients.createdAt)),
      db
        .select()
        .from(appointments)
        .orderBy(asc(appointments.date), asc(appointments.time)),
      db
        .select()
        .from(transactions)
        .orderBy(desc(transactions.date), desc(transactions.createdAt)),
    ]);

  const mappedUsers = userRows.map(mapUser);
  const staff: StaffMember[] =
    userRows.length > 0 ? userRows.map(mapStaff) : [...DEFAULT_STAFF];
  const activeProfessionals = staff
    .filter((m) => m.active && m.role !== 'admin')
    .map((m) => m.displayName);

  const fullSnapshot: StudioSnapshot = {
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
  };

  return currentUser
    ? filterSnapshotForUser(fullSnapshot, currentUser)
    : fullSnapshot;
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
  const [inserted] = await db
    .insert(appointments)
    .values({
      id: generateId('apt'),
      clientId: input.clientId || null,
      serviceId: input.serviceId || null,
      price: input.price,
      duration: input.duration,
      date: input.date,
      time: input.time,
      professional: input.professional,
      status: input.status,
      notes: input.notes ?? '',
    })
    .returning();

  return mapAppointment(inserted);
}

export async function updateAppointmentRecord(
  id: string,
  input: AppointmentFormInput
): Promise<Appointment | null> {
  const db = getDb();
  const [updated] = await db
    .update(appointments)
    .set({
      clientId: input.clientId || null,
      serviceId: input.serviceId || null,
      price: input.price,
      duration: input.duration,
      date: input.date,
      time: input.time,
      professional: input.professional,
      status: input.status,
      notes: input.notes ?? '',
    })
    .where(eq(appointments.id, id))
    .returning();

  return updated ? mapAppointment(updated) : null;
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

    const [clientRows, serviceRows] = await Promise.all([
      aptRow.clientId
        ? tx.select().from(clients).where(eq(clients.id, aptRow.clientId))
        : Promise.resolve([]),
      aptRow.serviceId
        ? tx.select().from(services).where(eq(services.id, aptRow.serviceId))
        : Promise.resolve([]),
    ]);

    const clientRow = clientRows[0] ?? null;
    const serviceRow = serviceRows[0] ?? null;

    const [updatedApt] = await tx
      .update(appointments)
      .set({
        status: 'Completado',
        price: input.amount,
      })
      .where(eq(appointments.id, id))
      .returning();

    const serviceName = serviceRow?.name ?? 'Servicio';
    const clientName = clientRow?.name ?? 'Clienta';
    const category =
      (serviceRow?.category as TransactionCategory) ?? 'Manicura';

    const [insertedTx] = await tx
      .insert(transactions)
      .values({
        id: generateId('tx'),
        type: 'Ingreso',
        concept: `${serviceName} — ${clientName}`,
        amount: input.amount,
        date: getTodayISO(),
        method: input.method,
        category,
        appointmentId: id,
      })
      .returning();

    let updatedClient: Client | null = null;
    if (aptRow.clientId) {
      const [cli] = await tx
        .update(clients)
        .set({
          visits: sql`${clients.visits} + 1`,
          totalSpent: sql`${clients.totalSpent} + ${input.amount}`,
        })
        .where(eq(clients.id, aptRow.clientId))
        .returning();

      if (cli) {
        updatedClient = mapClient(cli);
      }
    }

    return {
      appointment: mapAppointment(updatedApt),
      transaction: mapTransaction(insertedTx),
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
// Portal público de autogestión de turnos (/reservar)
// ============================================================================

export async function fetchPublicBookingCatalog(): Promise<PublicBookingCatalog> {
  const db = getDb();
  const today = getTodayISO();

  const [serviceRows, userRows, busyRows] = await Promise.all([
    db
      .select()
      .from(services)
      .orderBy(asc(services.category), asc(services.name)),
    db
      .select()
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
          ne(appointments.status, 'Cancelado')
        )
      ),
  ]);

  const activeStaff = userRows.map(mapStaff);
  const specialists = activeStaff.filter((m) => m.role !== 'admin');

  return {
    services: serviceRows.map(mapService),
    staff: specialists.length > 0 ? specialists : activeStaff,
    busySlots: busyRows,
  };
}

export async function createPublicBookingRecord(
  input: PublicBookingCreateInput
): Promise<PublicBookingRecord> {
  const db = getDb();
  const today = getTodayISO();

  if (input.date < today) {
    throw new DomainError(
      'No se pueden solicitar turnos en fechas pasadas.',
      400
    );
  }

  return db.transaction(async (tx) => {
    const [serviceRow] = await tx
      .select()
      .from(services)
      .where(eq(services.id, input.serviceId));

    if (!serviceRow) {
      throw new DomainError('El servicio seleccionado no está disponible.', 404);
    }

    const serviceCategory = serviceRow.category as ServiceCategory;

    const activeUsers = await tx
      .select()
      .from(users)
      .where(eq(users.active, true));

    const matchedProf = activeUsers.find(
      (u) =>
        u.displayName.trim().toLowerCase() ===
          input.professional.trim().toLowerCase() &&
        getRoleRubros(u.role as UserRole).includes(serviceCategory)
    );

    if (!matchedProf) {
      throw new DomainError(
        'La profesional seleccionada no está disponible para este rubro.',
        400
      );
    }

    // Verifica disponibilidad real de forma atómica dentro de la transacción
    const dayAppointments = await tx
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.date, input.date),
          ne(appointments.status, 'Cancelado')
        )
      );

    const candStart = timeToMinutes(input.time);
    const candEnd = candStart + Math.max(15, serviceRow.duration);
    const targetProfLower = matchedProf.displayName.trim().toLowerCase();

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
        'Ese horario acaba de ocuparse. Por favor elegí otro horario disponible.',
        409
      );
    }

    // Reutiliza clienta existente por teléfono o crea una nueva ficha
    const allClients = await tx.select().from(clients);
    const existingClient = allClients.find((cli) =>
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

    // Genera un código de reserva único
    let bookingCode = generateBookingCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const [collision] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(eq(appointments.bookingCode, bookingCode));
      if (!collision) break;
      bookingCode = generateBookingCode();
    }

    const [created] = await tx
      .insert(appointments)
      .values({
        id: generateId('apt'),
        clientId,
        serviceId: serviceRow.id,
        price: serviceRow.price,
        duration: serviceRow.duration,
        date: input.date,
        time: input.time,
        professional: matchedProf.displayName,
        status: 'Confirmado',
        notes: input.notes.trim(),
        source: 'web',
        bookingCode,
      })
      .returning();

    return {
      id: created.id,
      bookingCode,
      serviceName: serviceRow.name,
      serviceCategory,
      professional: created.professional,
      date: created.date,
      time: created.time,
      duration: created.duration,
      price: created.price,
      status: created.status as AppointmentStatus,
      clientName: clientDisplayName,
      notes: created.notes,
    };
  });
}

export async function lookupPublicBookingRecord(
  input: PublicBookingLookupInput
): Promise<PublicBookingRecord> {
  const db = getDb();
  const normalizedCode = input.bookingCode.trim().toUpperCase();

  const [aptRow] = await db
    .select()
    .from(appointments)
    .where(eq(appointments.bookingCode, normalizedCode));

  if (!aptRow || !aptRow.clientId) {
    throw new DomainError(
      'No encontramos un turno con ese código y WhatsApp.',
      404
    );
  }

  const [clientRows, serviceRows] = await Promise.all([
    db.select().from(clients).where(eq(clients.id, aptRow.clientId)),
    aptRow.serviceId
      ? db.select().from(services).where(eq(services.id, aptRow.serviceId))
      : Promise.resolve([]),
  ]);

  const clientRow = clientRows[0];
  const serviceRow = serviceRows[0];

  if (!clientRow || !phonesMatch(clientRow.phone, input.phone)) {
    throw new DomainError(
      'No encontramos un turno con ese código y WhatsApp.',
      404
    );
  }

  return {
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
  };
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

    const [clientRows, serviceRows] = await Promise.all([
      tx.select().from(clients).where(eq(clients.id, aptRow.clientId)),
      aptRow.serviceId
        ? tx.select().from(services).where(eq(services.id, aptRow.serviceId))
        : Promise.resolve([]),
    ]);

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
