import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { DaySchedule, WeekdayKey } from '@/types/studio';

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    displayName: text('display_name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('manicurista'), // 'admin' | 'manicurista' | 'peluquera' | 'ambos'
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('users_username_unique_idx').on(table.username),
    index('users_role_idx').on(table.role),
    index('users_active_idx').on(table.active),
    check(
      'users_role_check',
      sql`${table.role} IN ('admin', 'manicurista', 'peluquera', 'ambos')`
    ),
  ]
);

export const services = pgTable(
  'services',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(), // 'Manicura' | 'Peluquería'
    price: integer('price').notNull(),
    duration: integer('duration').notNull(),
    desc: text('description').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('services_category_idx').on(table.category)]
);

export const clients = pgTable(
  'clients',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    instagram: text('instagram').notNull().default(''),
    notes: text('notes').notNull().default(''),
    visits: integer('visits').notNull().default(0),
    totalSpent: integer('total_spent').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('clients_name_idx').on(table.name)]
);

export const appointments = pgTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').references(() => clients.id, {
      onDelete: 'set null',
    }),
    serviceId: text('service_id').references(() => services.id, {
      onDelete: 'set null',
    }),
    price: integer('price').notNull(),
    deposit: integer('deposit').notNull().default(0),
    depositMethod: text('deposit_method'),
    duration: integer('duration').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    time: text('time').notNull(), // HH:mm
    professional: text('professional').notNull(),
    status: text('status').notNull().default('Confirmado'),
    notes: text('notes').notNull().default(''),
    source: text('source').notNull().default('salon'), // 'salon' | 'web'
    bookingCode: text('booking_code'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('appointments_date_time_idx').on(table.date, table.time),
    index('appointments_status_idx').on(table.status),
    index('appointments_client_id_idx').on(table.clientId),
    index('appointments_service_id_idx').on(table.serviceId),
    uniqueIndex('appointments_booking_code_unique_idx')
      .on(table.bookingCode)
      .where(sql`${table.bookingCode} IS NOT NULL`),
    check(
      'appointments_source_check',
      sql`${table.source} IN ('salon', 'web')`
    ),
    check(
      'appointments_status_check',
      sql`${table.status} IN ('Confirmado', 'En Atención', 'Completado', 'Cancelado', 'No asistió')`
    ),
    check('appointments_deposit_check', sql`${table.deposit} >= 0`),
    check(
      'appointments_deposit_method_check',
      sql`${table.depositMethod} IS NULL OR ${table.depositMethod} IN ('Efectivo', 'Transferencia', 'Tarjeta / Mercado Pago')`
    ),
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    type: text('type').notNull(), // 'Ingreso' | 'Egreso'
    concept: text('concept').notNull(),
    amount: integer('amount').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    method: text('method').notNull(),
    category: text('category').notNull().default('Otros'),
    appointmentId: text('appointment_id').references(() => appointments.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('transactions_date_idx').on(table.date),
    index('transactions_type_idx').on(table.type),
    index('transactions_appointment_id_idx').on(table.appointmentId),
  ]
);

export const scheduleSettings = pgTable(
  'schedule_settings',
  {
    id: text('id').primaryKey(),
    minSlotMinutes: integer('min_slot_minutes').notNull().default(45),
    days: jsonb('days').$type<Record<WeekdayKey, DaySchedule>>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      'schedule_settings_min_slot_check',
      sql`${table.minSlotMinutes} >= 15 AND ${table.minSlotMinutes} <= 180`
    ),
  ]
);

export const blockedDates = pgTable(
  'blocked_dates',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(), // YYYY-MM-DD
    professional: text('professional'), // null = todo el salón
    reason: text('reason').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('blocked_dates_date_idx').on(table.date),
    index('blocked_dates_date_professional_idx').on(
      table.date,
      table.professional
    ),
  ]
);
