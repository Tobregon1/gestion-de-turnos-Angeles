import { asc, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  appointments,
  clients,
  professionals,
  services,
  transactions,
} from '@/db/schema';
import { generateId, getTodayISO } from '@/lib/formatters';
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
  CheckoutResult,
  Client,
  PaymentMethod,
  Service,
  ServiceCategory,
  StudioSnapshot,
  Transaction,
  TransactionCategory,
  TransactionType,
} from '@/types/studio';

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

export async function fetchStudioSnapshot(): Promise<StudioSnapshot> {
  const db = getDb();

  const [profRows, serviceRows, clientRows, appointmentRows, transactionRows] =
    await Promise.all([
      db
        .select()
        .from(professionals)
        .where(eq(professionals.active, true))
        .orderBy(asc(professionals.name)),
      db.select().from(services).orderBy(asc(services.category), asc(services.name)),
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

  return {
    professionals:
      profRows.length > 0
        ? profRows.map((p) => p.name)
        : [...DEFAULT_PROFESSIONALS],
    services: serviceRows.map(mapService),
    clients: clientRows.map(mapClient),
    appointments: appointmentRows.map(mapAppointment),
    transactions: transactionRows.map(mapTransaction),
  };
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
    const category = (serviceRow?.category as TransactionCategory) ?? 'Manicura';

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
