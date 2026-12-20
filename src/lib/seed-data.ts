import { getOffsetDateISO, getTodayISO } from '@/lib/formatters';
import type {
  StaffMember,
  StudioSnapshot,
  StudioUser,
  UserRole,
} from '@/types/studio';

export interface SeedUserAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  demoPassword: string;
}

export const DEFAULT_USER_ACCOUNTS: SeedUserAccount[] = [
  {
    id: 'usr_admin',
    username: 'admin',
    displayName: 'Ángeles (Admin)',
    role: 'admin',
    active: true,
    demoPassword: 'admin123',
  },
  {
    id: 'usr_valentina',
    username: 'valentina',
    displayName: 'Valentina (Manicura)',
    role: 'manicurista',
    active: true,
    demoPassword: '123456',
  },
  {
    id: 'usr_sofia',
    username: 'sofia',
    displayName: 'Sofía (Manicura)',
    role: 'manicurista',
    active: true,
    demoPassword: '123456',
  },
  {
    id: 'usr_camila',
    username: 'camila',
    displayName: 'Camila (Peluquería)',
    role: 'peluquera',
    active: true,
    demoPassword: '123456',
  },
  {
    id: 'usr_lucia',
    username: 'lucia',
    displayName: 'Lucía (Colorista)',
    role: 'peluquera',
    active: true,
    demoPassword: '123456',
  },
];

export const DEFAULT_STAFF: StaffMember[] = DEFAULT_USER_ACCOUNTS.map(
  ({ id, displayName, role, active }) => ({
    id,
    displayName,
    role,
    active,
  })
);

export const DEFAULT_USERS: StudioUser[] = DEFAULT_USER_ACCOUNTS.map(
  ({ id, username, displayName, role, active }) => ({
    id,
    username,
    displayName,
    role,
    active,
  })
);

export const DEFAULT_PROFESSIONALS: string[] = DEFAULT_USER_ACCOUNTS.filter(
  (u) => u.role !== 'admin' && u.active
).map((u) => u.displayName);

export function getSeedData(): StudioSnapshot {
  const today = getTodayISO();
  const yesterday = getOffsetDateISO(-1);
  const twoDaysAgo = getOffsetDateISO(-2);
  const threeDaysAgo = getOffsetDateISO(-3);
  const tomorrow = getOffsetDateISO(1);

  return {
    professionals: [...DEFAULT_PROFESSIONALS],
    staff: DEFAULT_STAFF.map((member) => ({ ...member })),
    users: DEFAULT_USERS.map((user) => ({ ...user })),
    services: [
      {
        id: 'srv_1',
        name: 'Esmaltado Semipermanente',
        category: 'Manicura',
        price: 16500,
        duration: 60,
        desc: 'Limpieza de cutículas, limado y color semipermanente.',
      },
      {
        id: 'srv_2',
        name: 'Kapping Gel',
        category: 'Manicura',
        price: 21000,
        duration: 75,
        desc: 'Baño de gel fortalecedor sobre uña natural + esmaltado.',
      },
      {
        id: 'srv_3',
        name: 'Esculpidas en Acrílico',
        category: 'Manicura',
        price: 28000,
        duration: 120,
        desc: 'Extensión y estructura personalizada con diseño básico.',
      },
      {
        id: 'srv_4',
        name: 'Soft Gel',
        category: 'Manicura',
        price: 24500,
        duration: 90,
        desc: 'Extensiones livianas de cobertura completa y acabado natural.',
      },
      {
        id: 'srv_5',
        name: 'Spa de Manos',
        category: 'Manicura',
        price: 14000,
        duration: 45,
        desc: 'Exfoliación, máscara nutritiva de karité y masaje relajante.',
      },
      {
        id: 'srv_6',
        name: 'Corte y Brushing',
        category: 'Peluquería',
        price: 22000,
        duration: 60,
        desc: 'Lavado terapéutico, corte de diseño y brushing modelado.',
      },
      {
        id: 'srv_7',
        name: 'Balayage',
        category: 'Peluquería',
        price: 68000,
        duration: 180,
        desc: 'Iluminación a mano alzada + matiz + baño de crema.',
      },
      {
        id: 'srv_8',
        name: 'Tintura Completa',
        category: 'Peluquería',
        price: 36000,
        duration: 90,
        desc: 'Coloración integral de raíz a puntas con protección capilar.',
      },
      {
        id: 'srv_9',
        name: 'Nutrición Capilar',
        category: 'Peluquería',
        price: 19500,
        duration: 45,
        desc: 'Ampolla reconstructora con calor húmedo y sellado de cutícula.',
      },
      {
        id: 'srv_10',
        name: 'Alisado Definitivo',
        category: 'Peluquería',
        price: 54000,
        duration: 150,
        desc: 'Alisado sin formol con keratina orgánica y brillo espejo.',
      },
    ],
    clients: [
      {
        id: 'cli_1',
        name: 'Martina Gómez',
        phone: '5491154829101',
        instagram: '@martu.gomez',
        notes:
          'Prefiere uñas almendradas cortas, tonos vía láctea o nude rosado.',
        visits: 6,
        totalSpent: 112000,
      },
      {
        id: 'cli_2',
        name: 'Florencia Pereyra',
        phone: '5491163918274',
        instagram: '@florpereyra',
        notes:
          'Fórmula tinte: 7.1 + 7.0 partes iguales con 20 vol. Cuero cabelludo sensible.',
        visits: 4,
        totalSpent: 148000,
      },
      {
        id: 'cli_3',
        name: 'Julieta Alarcón',
        phone: '5491147291038',
        instagram: '@juli.alarcon',
        notes:
          'Le encanta el Kapping Gel con french fino. Toma café sin azúcar.',
        visits: 8,
        totalSpent: 164500,
      },
      {
        id: 'cli_4',
        name: 'Agustina Rossi',
        phone: '5491159023841',
        instagram: '@agusrossi_',
        notes:
          'Cabello fino con decoloración previa. Siempre aplicar protector térmico.',
        visits: 3,
        totalSpent: 95000,
      },
      {
        id: 'cli_5',
        name: 'Candela Benítez',
        phone: '5491161284950',
        instagram: '@candebenitez',
        notes: 'Soft Gel largo N°2. Alergia leve a perfumes muy fuertes.',
        visits: 5,
        totalSpent: 121000,
      },
    ],
    appointments: [
      {
        id: 'apt_1',
        clientId: 'cli_1',
        serviceId: 'srv_2',
        price: 21000,
        duration: 75,
        date: today,
        time: '10:00',
        professional: 'Valentina (Manicura)',
        status: 'Completado',
        notes: 'Base milky + brillo',
      },
      {
        id: 'apt_2',
        clientId: 'cli_2',
        serviceId: 'srv_8',
        price: 36000,
        duration: 90,
        date: today,
        time: '11:30',
        professional: 'Lucía (Colorista)',
        status: 'En Atención',
        notes: 'Retoque de raíz y brillo',
      },
      {
        id: 'apt_3',
        clientId: 'cli_3',
        serviceId: 'srv_1',
        price: 16500,
        duration: 60,
        date: today,
        time: '14:00',
        professional: 'Sofía (Manicura)',
        status: 'Confirmado',
        notes: 'Diseño minimalista',
      },
      {
        id: 'apt_4',
        clientId: 'cli_4',
        serviceId: 'srv_6',
        price: 22000,
        duration: 60,
        date: today,
        time: '16:30',
        professional: 'Camila (Peluquería)',
        status: 'Confirmado',
        notes: 'Corte en capas suaves',
      },
      {
        id: 'apt_5',
        clientId: 'cli_5',
        serviceId: 'srv_4',
        price: 24500,
        duration: 90,
        date: tomorrow,
        time: '10:30',
        professional: 'Valentina (Manicura)',
        status: 'Confirmado',
        notes: 'Trae foto de referencia',
      },
    ],
    transactions: [
      {
        id: 'tx_1',
        type: 'Ingreso',
        concept: 'Kapping Gel — Martina Gómez',
        amount: 21000,
        date: today,
        method: 'Transferencia',
        category: 'Manicura',
        appointmentId: 'apt_1',
      },
      {
        id: 'tx_2',
        type: 'Ingreso',
        concept: 'Balayage — Agustina Rossi',
        amount: 68000,
        date: yesterday,
        method: 'Tarjeta / Mercado Pago',
        category: 'Peluquería',
      },
      {
        id: 'tx_3',
        type: 'Ingreso',
        concept: 'Soft Gel — Candela Benítez',
        amount: 24500,
        date: yesterday,
        method: 'Efectivo',
        category: 'Manicura',
      },
      {
        id: 'tx_4',
        type: 'Egreso',
        concept: 'Compra de insumos (Geles y Limas)',
        amount: 32000,
        date: yesterday,
        method: 'Transferencia',
        category: 'Insumos',
      },
      {
        id: 'tx_5',
        type: 'Ingreso',
        concept: 'Corte y Brushing — Florencia Pereyra',
        amount: 22000,
        date: twoDaysAgo,
        method: 'Efectivo',
        category: 'Peluquería',
      },
      {
        id: 'tx_6',
        type: 'Ingreso',
        concept: 'Esculpidas en Acrílico — Julieta Alarcón',
        amount: 28000,
        date: threeDaysAgo,
        method: 'Tarjeta / Mercado Pago',
        category: 'Manicura',
      },
      {
        id: 'tx_7',
        type: 'Egreso',
        concept: 'Reposición de tinturas y oxidantes',
        amount: 45000,
        date: threeDaysAgo,
        method: 'Efectivo',
        category: 'Insumos',
      },
    ],
  };
}
