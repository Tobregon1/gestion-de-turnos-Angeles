import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const professionals = pgTable('professionals', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  specialty: text('specialty').notNull().default('Manicura'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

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
    duration: integer('duration').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD
    time: text('time').notNull(), // HH:mm
    professional: text('professional').notNull(),
    status: text('status').notNull().default('Confirmado'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('appointments_date_time_idx').on(table.date, table.time),
    index('appointments_status_idx').on(table.status),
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
  ]
);
