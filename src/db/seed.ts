import { getSeedData } from '@/lib/seed-data';
import { getDb } from './index';
import {
  appointments,
  clients,
  professionals,
  services,
  transactions,
} from './schema';

export async function resetAndSeedDatabase(): Promise<void> {
  const db = getDb();
  const seed = getSeedData();

  await db.transaction(async (tx) => {
    await tx.delete(transactions);
    await tx.delete(appointments);
    await tx.delete(clients);
    await tx.delete(services);
    await tx.delete(professionals);

    await tx.insert(professionals).values(
      seed.professionals.map((name, index) => ({
        id: `prof_${index + 1}`,
        name,
        specialty: name.includes('Manicura') ? 'Manicura' : 'Peluquería',
        active: true,
      }))
    );

    await tx.insert(services).values(
      seed.services.map((srv) => ({
        id: srv.id,
        name: srv.name,
        category: srv.category,
        price: srv.price,
        duration: srv.duration,
        desc: srv.desc,
      }))
    );

    await tx.insert(clients).values(
      seed.clients.map((cli) => ({
        id: cli.id,
        name: cli.name,
        phone: cli.phone,
        instagram: cli.instagram,
        notes: cli.notes,
        visits: cli.visits,
        totalSpent: cli.totalSpent,
      }))
    );

    await tx.insert(appointments).values(
      seed.appointments.map((apt) => ({
        id: apt.id,
        clientId: apt.clientId,
        serviceId: apt.serviceId,
        price: apt.price,
        duration: apt.duration,
        date: apt.date,
        time: apt.time,
        professional: apt.professional,
        status: apt.status,
        notes: apt.notes,
      }))
    );

    await tx.insert(transactions).values(
      seed.transactions.map((t) => ({
        id: t.id,
        type: t.type,
        concept: t.concept,
        amount: t.amount,
        date: t.date,
        method: t.method,
        category: t.category,
        appointmentId: t.appointmentId ?? null,
      }))
    );
  });
}

// Permite ejecutar `npm run db:seed` directamente desde CLI
const isCliExecution =
  typeof process !== 'undefined' &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/seed.ts');

if (isCliExecution) {
  resetAndSeedDatabase()
    .then(() => {
      console.log('✓ Angeles: base de datos inicializada con datos de ejemplo.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('✗ Error al ejecutar el seed:', err);
      process.exit(1);
    });
}
