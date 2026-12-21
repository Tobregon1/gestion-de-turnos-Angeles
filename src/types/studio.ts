export type ServiceCategory = 'Manicura' | 'Peluquería';

export type UserRole = 'admin' | 'manicurista' | 'peluquera' | 'ambos';

export type AppointmentStatus =
  | 'Confirmado'
  | 'En Atención'
  | 'Completado'
  | 'Cancelado'
  | 'No asistió';

export type AppointmentSource = 'salon' | 'web';

export type TransactionType = 'Ingreso' | 'Egreso';

export type PaymentMethod =
  | 'Efectivo'
  | 'Transferencia'
  | 'Tarjeta / Mercado Pago';

export type TransactionCategory =
  | 'Manicura'
  | 'Peluquería'
  | 'Insumos'
  | 'Otros'
  | 'Egreso';

export type StorageMode = 'postgres' | 'local';

export interface StudioUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt?: string;
}

export interface StaffMember {
  id: string;
  displayName: string;
  role: UserRole;
  active: boolean;
}

export interface Service {
  id: string;
  name: string;
  category: ServiceCategory;
  price: number;
  duration: number;
  desc: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  instagram: string;
  notes: string;
  visits: number;
  totalSpent: number;
}

export interface Appointment {
  id: string;
  clientId: string;
  serviceId: string;
  price: number;
  deposit?: number;
  depositMethod?: PaymentMethod | null;
  duration: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  professional: string;
  status: AppointmentStatus;
  notes: string;
  source?: AppointmentSource;
  bookingCode?: string | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  concept: string;
  amount: number;
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  category: TransactionCategory;
  appointmentId?: string | null;
}

export interface DaySchedule {
  enabled: boolean;
  start: string; // HH:mm
  end: string; // HH:mm
}

export type WeekdayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export interface WeeklyScheduleConfig {
  minSlotMinutes: number;
  days: Record<WeekdayKey, DaySchedule>;
}

export interface BlockedDate {
  id: string;
  date: string; // YYYY-MM-DD
  professional: string | null; // null = todo el salón
  reason: string;
}

export interface StudioSnapshot {
  professionals: string[];
  staff: StaffMember[];
  users?: StudioUser[];
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];
  schedule: WeeklyScheduleConfig;
  blockedDates: BlockedDate[];
}

export interface CheckoutInput {
  amount: number;
  method: PaymentMethod;
}

export interface CheckoutResult {
  appointment: Appointment;
  transaction: Transaction | null;
  client: Client | null;
}

export interface BusySlot {
  date: string;
  time: string;
  duration: number;
  professional: string;
}

export interface PublicBookingCatalog {
  services: Service[];
  staff: StaffMember[];
  busySlots: BusySlot[];
  schedule: WeeklyScheduleConfig;
  blockedDates: BlockedDate[];
}

export type PublicBookingMode = ServiceCategory | 'Ambas';

export interface PublicBookingRecord {
  id: string;
  bookingCode: string;
  serviceName: string;
  serviceCategory: ServiceCategory;
  professional: string;
  date: string;
  time: string;
  duration: number;
  price: number;
  status: AppointmentStatus;
  clientName: string;
  notes: string;
}

export interface PublicBookingResult {
  groupCode: string;
  bookings: PublicBookingRecord[];
}
