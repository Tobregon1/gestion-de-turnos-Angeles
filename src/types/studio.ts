export type ServiceCategory = 'Manicura' | 'Peluquería';

export type UserRole = 'admin' | 'manicurista' | 'peluquera' | 'ambos';

export type AppointmentStatus =
  | 'Confirmado'
  | 'En Atención'
  | 'Completado'
  | 'Cancelado';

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
  duration: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  professional: string;
  status: AppointmentStatus;
  notes: string;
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

export interface StudioSnapshot {
  professionals: string[];
  staff: StaffMember[];
  users?: StudioUser[];
  services: Service[];
  clients: Client[];
  appointments: Appointment[];
  transactions: Transaction[];
}

export interface CheckoutInput {
  amount: number;
  method: PaymentMethod;
}

export interface CheckoutResult {
  appointment: Appointment;
  transaction: Transaction;
  client: Client | null;
}
