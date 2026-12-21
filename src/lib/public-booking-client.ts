import {
  generateBookingCode,
  intervalsOverlap,
  isAppointmentActiveStatus,
  normalizeWeeklySchedule,
  phonesMatch,
  timeToMinutes,
  validateSlotAgainstSchedule,
} from '@/lib/availability';
import { BRAND } from '@/lib/brand';
import { generateId, getTodayISO } from '@/lib/formatters';
import { getRoleRubros } from '@/lib/permissions';
import { DEFAULT_STAFF, getSeedData } from '@/lib/seed-data';
import type {
  PublicBookingLookupInput,
  PublicBookingRequestInput,
} from '@/lib/validators';
import type {
  Appointment,
  Client,
  PublicBookingCatalog,
  PublicBookingRecord,
  PublicBookingResult,
  ServiceCategory,
  StaffMember,
  StorageMode,
  StudioSnapshot,
  StudioUser,
} from '@/types/studio';

const STORAGE_KEY = BRAND.storageKey;
const USERS_STORAGE_KEY = 'angeles_users_v2';

function readLocalData(): StudioSnapshot {
  if (typeof window === 'undefined') return getSeedData();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as StudioSnapshot;
    }
  } catch {
    // Fallback al seed
  }
  const seed = getSeedData();
  writeLocalData(seed);
  return seed;
}

function writeLocalData(data: StudioSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        professionals: data.professionals,
        services: data.services,
        clients: data.clients,
        appointments: data.appointments,
        transactions: data.transactions,
        schedule: normalizeWeeklySchedule(data.schedule),
        blockedDates: data.blockedDates ?? [],
      })
    );
  } catch {
    // Ignora errores de cuota
  }
}

function readLocalStaff(): StaffMember[] {
  if (typeof window === 'undefined') {
    return DEFAULT_STAFF.filter((m) => m.active && m.role !== 'admin');
  }
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudioUser[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const active = parsed
          .filter((u) => u.active)
          .map((u) => ({
            id: u.id,
            displayName: u.displayName,
            role: u.role,
            active: u.active,
          }));
        const specialists = active.filter((m) => m.role !== 'admin');
        return specialists.length > 0 ? specialists : active;
      }
    }
  } catch {
    // Fallback
  }
  return DEFAULT_STAFF.filter((m) => m.active && m.role !== 'admin');
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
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
        : 'No se pudo completar la operación'
    );
  }
  return payload as T;
}

export interface PublicBookingClient {
  fetchCatalog(): Promise<PublicBookingCatalog>;
  createBooking(input: PublicBookingRequestInput): Promise<PublicBookingResult>;
  lookupBookings(
    input: PublicBookingLookupInput
  ): Promise<PublicBookingRecord[]>;
  cancelBooking(input: PublicBookingLookupInput): Promise<PublicBookingRecord>;
}

export function getPublicBookingClient(mode: StorageMode): PublicBookingClient {
  if (mode === 'postgres') {
    return {
      async fetchCatalog() {
        const res = await apiJson<{ data: PublicBookingCatalog }>(
          '/api/public/booking',
          { cache: 'no-store' }
        );
        return res.data;
      },
      async createBooking(input) {
        const res = await apiJson<{
          data: PublicBookingRecord;
          groupCode?: string;
          bookings?: PublicBookingRecord[];
        }>('/api/public/booking', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        const bookings = res.bookings ?? [res.data];
        return {
          groupCode: res.groupCode ?? bookings[0]?.bookingCode ?? '',
          bookings,
        };
      },
      async lookupBookings(input) {
        const res = await apiJson<{
          data: PublicBookingRecord;
          bookings?: PublicBookingRecord[];
        }>('/api/public/booking/lookup', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        return res.bookings ?? [res.data];
      },
      async cancelBooking(input) {
        const res = await apiJson<{ data: PublicBookingRecord }>(
          '/api/public/booking/cancel',
          {
            method: 'POST',
            body: JSON.stringify(input),
          }
        );
        return res.data;
      },
    };
  }

  // Modo Local (LocalStorage)
  return {
    async fetchCatalog() {
      const data = readLocalData();
      const staff = readLocalStaff();
      const today = getTodayISO();
      const busySlots = data.appointments
        .filter(
          (apt) => isAppointmentActiveStatus(apt.status) && apt.date >= today
        )
        .map((apt) => ({
          date: apt.date,
          time: apt.time,
          duration: apt.duration,
          professional: apt.professional,
        }));
      const schedule = normalizeWeeklySchedule(data.schedule);
      const blockedDates = (data.blockedDates ?? []).filter(
        (b) => b.date >= today
      );
      return {
        services: data.services,
        staff,
        busySlots,
        schedule,
        blockedDates,
      };
    },

    async createBooking(input) {
      const today = getTodayISO();
      if (input.date < today) {
        throw new Error('No se pueden solicitar turnos en fechas pasadas.');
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

      const data = readLocalData();
      const staff = readLocalStaff();
      const schedule = normalizeWeeklySchedule(data.schedule);
      const blockedDates = data.blockedDates ?? [];

      const resolvedItems = rawItems
        .map((item) => {
          const service = data.services.find((s) => s.id === item.serviceId);
          if (!service) {
            throw new Error(
              'Uno de los servicios seleccionados no está disponible.'
            );
          }

          const matchedProf = staff.find(
            (m) =>
              m.displayName.trim().toLowerCase() ===
                item.professional.trim().toLowerCase() &&
              getRoleRubros(m.role).includes(service.category)
          );
          if (!matchedProf) {
            throw new Error(
              `La profesional seleccionada no está disponible para ${service.category}.`
            );
          }

          const scheduleCheck = validateSlotAgainstSchedule({
            dateISO: input.date,
            time: item.time,
            duration: service.duration,
            professional: matchedProf.displayName,
            schedule,
            blockedDates,
          });
          if (!scheduleCheck.ok) {
            throw new Error(scheduleCheck.reason);
          }

          return {
            service,
            professionalName: matchedProf.displayName,
            time: item.time,
          };
        })
        .toSorted((a, b) => a.time.localeCompare(b.time));

      if (resolvedItems.length === 2) {
        const [first, second] = resolvedItems;
        if (
          intervalsOverlap(
            first.time,
            first.service.duration,
            second.time,
            second.service.duration
          )
        ) {
          throw new Error(
            'Los horarios elegidos para Manicura y Peluquería se superponen. Elegí horarios consecutivos o separados.'
          );
        }
      }

      for (const item of resolvedItems) {
        const candStart = timeToMinutes(item.time);
        const candEnd = candStart + Math.max(15, item.service.duration);
        const hasConflict = data.appointments.some((apt) => {
          if (!isAppointmentActiveStatus(apt.status)) return false;
          if (apt.date !== input.date) return false;
          if (
            apt.professional.trim().toLowerCase() !==
            item.professionalName.trim().toLowerCase()
          ) {
            return false;
          }
          const aptStart = timeToMinutes(apt.time);
          const aptEnd = aptStart + Math.max(15, apt.duration);
          return candStart < aptEnd && aptStart < candEnd;
        });

        if (hasConflict) {
          throw new Error(
            `El horario de las ${item.time} para ${item.service.category} acaba de ocuparse. Por favor elegí otro horario disponible.`
          );
        }
      }

      let client = data.clients.find((c) => phonesMatch(c.phone, input.phone));
      if (!client) {
        const createdClient: Client = {
          id: generateId('cli'),
          name: input.clientName.trim(),
          phone: input.phone.trim(),
          instagram: input.instagram.trim(),
          notes: '',
          visits: 0,
          totalSpent: 0,
        };
        data.clients = [createdClient, ...data.clients];
        client = createdClient;
      }

      let groupCode = generateBookingCode();
      while (
        data.appointments.some(
          (a) =>
            a.bookingCode === groupCode ||
            a.bookingCode?.startsWith(`${groupCode}-`)
        )
      ) {
        groupCode = generateBookingCode();
      }

      const bookings: PublicBookingRecord[] = [];
      const newApts: Appointment[] = [];

      for (let index = 0; index < resolvedItems.length; index++) {
        const item = resolvedItems[index];
        const bookingCode =
          resolvedItems.length > 1 ? `${groupCode}-${index + 1}` : groupCode;

        const createdApt: Appointment = {
          id: generateId('apt'),
          clientId: client.id,
          serviceId: item.service.id,
          price: item.service.price,
          duration: item.service.duration,
          date: input.date,
          time: item.time,
          professional: item.professionalName,
          status: 'Confirmado',
          notes: input.notes.trim(),
          source: 'web',
          bookingCode,
        };
        newApts.push(createdApt);
        bookings.push({
          id: createdApt.id,
          bookingCode,
          serviceName: item.service.name,
          serviceCategory: item.service.category,
          professional: createdApt.professional,
          date: createdApt.date,
          time: createdApt.time,
          duration: createdApt.duration,
          price: createdApt.price,
          status: createdApt.status,
          clientName: client.name,
          notes: createdApt.notes,
        });
      }

      data.appointments = [...data.appointments, ...newApts];
      writeLocalData(data);

      return { groupCode, bookings };
    },

    async lookupBookings(input) {
      const data = readLocalData();
      const code = input.bookingCode.trim().toUpperCase();
      const matchedApts = data.appointments
        .filter(
          (a) =>
            a.bookingCode === code ||
            a.bookingCode?.startsWith(`${code}-`)
        )
        .toSorted((a, b) =>
          `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
        );

      const records: PublicBookingRecord[] = [];
      for (const apt of matchedApts) {
        const client = data.clients.find((c) => c.id === apt.clientId);
        if (!client || !phonesMatch(client.phone, input.phone)) continue;
        const service = data.services.find((s) => s.id === apt.serviceId);
        records.push({
          id: apt.id,
          bookingCode: apt.bookingCode ?? code,
          serviceName: service?.name ?? 'Servicio',
          serviceCategory:
            (service?.category as ServiceCategory) ?? 'Manicura',
          professional: apt.professional,
          date: apt.date,
          time: apt.time,
          duration: apt.duration,
          price: apt.price,
          status: apt.status,
          clientName: client.name,
          notes: apt.notes,
        });
      }

      if (records.length === 0) {
        throw new Error('No encontramos un turno con ese código y WhatsApp.');
      }

      return records;
    },

    async cancelBooking(input) {
      const data = readLocalData();
      const code = input.bookingCode.trim().toUpperCase();
      const apt = data.appointments.find((a) => a.bookingCode === code);
      if (!apt) {
        throw new Error('No encontramos un turno con ese código y WhatsApp.');
      }
      const client = data.clients.find((c) => c.id === apt.clientId);
      if (!client || !phonesMatch(client.phone, input.phone)) {
        throw new Error('No encontramos un turno con ese código y WhatsApp.');
      }
      if (apt.status === 'Completado') {
        throw new Error('Este turno ya fue completado y no se puede cancelar.');
      }
      if (apt.status === 'Cancelado') {
        throw new Error('Este turno ya se encuentra cancelado.');
      }
      if (apt.status === 'No asistió') {
        throw new Error(
          'Este turno fue marcado como No asistió y no se puede cancelar.'
        );
      }

      const updatedApt: Appointment = { ...apt, status: 'Cancelado' };
      data.appointments = data.appointments.map((a) =>
        a.id === apt.id ? updatedApt : a
      );
      writeLocalData(data);

      const service = data.services.find((s) => s.id === apt.serviceId);
      return {
        id: updatedApt.id,
        bookingCode: code,
        serviceName: service?.name ?? 'Servicio',
        serviceCategory: (service?.category as ServiceCategory) ?? 'Manicura',
        professional: updatedApt.professional,
        date: updatedApt.date,
        time: updatedApt.time,
        duration: updatedApt.duration,
        price: updatedApt.price,
        status: updatedApt.status,
        clientName: client.name,
        notes: updatedApt.notes,
      };
    },
  };
}
