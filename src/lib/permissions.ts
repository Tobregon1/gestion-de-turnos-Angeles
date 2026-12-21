import type {
  Appointment,
  BlockedDate,
  Service,
  ServiceCategory,
  StaffMember,
  StudioSnapshot,
  StudioUser,
  Transaction,
  TransactionCategory,
  UserRole,
} from '@/types/studio';

export interface RoleDefinition {
  role: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  rubros: ServiceCategory[];
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleDefinition> = {
  admin: {
    role: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    description:
      'Acceso total a todas las secciones, caja general y gestión de usuarios.',
    rubros: ['Manicura', 'Peluquería'],
  },
  manicurista: {
    role: 'manicurista',
    label: 'Manicurista',
    shortLabel: 'Manicurista',
    description:
      'Acceso exclusivo a Agenda y Turnos, Servicios y Clientas del rubro Manicura.',
    rubros: ['Manicura'],
  },
  peluquera: {
    role: 'peluquera',
    label: 'Peluquera',
    shortLabel: 'Peluquera',
    description:
      'Acceso exclusivo a Agenda y Turnos, Servicios y Clientas del rubro Peluquería.',
    rubros: ['Peluquería'],
  },
  ambos: {
    role: 'ambos',
    label: 'Manicurista y Peluquera',
    shortLabel: 'Ambos Rubros',
    description:
      'Acceso a Agenda y Turnos, Servicios y Clientas de ambos rubros (sin Finanzas ni Usuarios).',
    rubros: ['Manicura', 'Peluquería'],
  },
};

export const ROLE_OPTIONS: RoleDefinition[] = [
  ROLE_DEFINITIONS.admin,
  ROLE_DEFINITIONS.manicurista,
  ROLE_DEFINITIONS.peluquera,
  ROLE_DEFINITIONS.ambos,
];

export function isAdmin(user: Pick<StudioUser, 'role'> | null | undefined): boolean {
  return user?.role === 'admin';
}

export function getRoleRubros(role: UserRole): ServiceCategory[] {
  return ROLE_DEFINITIONS[role]?.rubros ?? [];
}

export function getAllowedRubros(
  user: Pick<StudioUser, 'role'> | null | undefined
): ServiceCategory[] {
  if (!user) return [];
  return getRoleRubros(user.role);
}

export function getUserRoleLabel(role: UserRole): string {
  return ROLE_DEFINITIONS[role]?.label ?? role;
}

export function getUserRoleShortLabel(role: UserRole): string {
  return ROLE_DEFINITIONS[role]?.shortLabel ?? role;
}

export function getUserSectionLabel(
  user: Pick<StudioUser, 'role'> | null | undefined
): string {
  if (!user) return '';
  if (user.role === 'admin') return 'Todos los rubros';
  if (user.role === 'manicurista') return 'Sección Manicura';
  if (user.role === 'peluquera') return 'Sección Peluquería';
  return 'Manicura y Peluquería';
}

export function canAccessRubro(
  user: Pick<StudioUser, 'role'> | null | undefined,
  rubro: ServiceCategory
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return getAllowedRubros(user).includes(rubro);
}

export function canManageUsers(
  user: Pick<StudioUser, 'role'> | null | undefined
): boolean {
  return isAdmin(user);
}

export function canViewDashboard(
  user: Pick<StudioUser, 'role'> | null | undefined
): boolean {
  return isAdmin(user);
}

export function canViewFinances(
  user: Pick<StudioUser, 'role'> | null | undefined
): boolean {
  return isAdmin(user);
}

export function getDefaultHomeRoute(
  user: Pick<StudioUser, 'role'> | null | undefined
): string {
  return isAdmin(user) ? '/' : '/agenda';
}

export function canDeleteClient(
  user: Pick<StudioUser, 'role'> | null | undefined
): boolean {
  return isAdmin(user);
}

export function canEditSalonSchedule(
  user: Pick<StudioUser, 'role'> | null | undefined
): boolean {
  return isAdmin(user);
}

export function canManageBlockedDate(
  user: Pick<StudioUser, 'role' | 'displayName'> | null | undefined,
  block: Pick<BlockedDate, 'professional'>
): boolean {
  if (!user) return false;
  if (isAdmin(user)) return true;
  return (
    Boolean(block.professional) &&
    block.professional!.trim().toLowerCase() ===
      user.displayName.trim().toLowerCase()
  );
}

export function canAccessService(
  user: Pick<StudioUser, 'role'> | null | undefined,
  service: Pick<Service, 'category'>
): boolean {
  return canAccessRubro(user, service.category);
}

export function canAccessAppointment(
  user: Pick<StudioUser, 'role'> | null | undefined,
  appointment: Pick<Appointment, 'serviceId' | 'professional'>,
  serviceMap: ReadonlyMap<string, Pick<Service, 'category'>>,
  staffByName?: ReadonlyMap<string, Pick<StaffMember, 'role'>>
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;

  const service = serviceMap.get(appointment.serviceId);
  if (service) {
    return canAccessRubro(user, service.category);
  }

  // Fallback si el servicio fue eliminado: inferir por profesional
  const staffMember = staffByName?.get(appointment.professional);
  if (staffMember) {
    const allowed = getAllowedRubros(user);
    return getRoleRubros(staffMember.role).some((r) => allowed.includes(r));
  }

  const lowerProf = appointment.professional.toLowerCase();
  if (lowerProf.includes('manicura')) return canAccessRubro(user, 'Manicura');
  if (
    lowerProf.includes('peluquer') ||
    lowerProf.includes('colorista')
  ) {
    return canAccessRubro(user, 'Peluquería');
  }

  return false;
}

export function canAccessTransaction(
  user: Pick<StudioUser, 'role'> | null | undefined,
  _tx?: Pick<Transaction, 'category'>
): boolean {
  void _tx;
  return isAdmin(user);
}

export function getAllowedTransactionCategories(
  user: Pick<StudioUser, 'role'> | null | undefined
): TransactionCategory[] {
  if (!isAdmin(user)) return [];
  return ['Manicura', 'Peluquería', 'Insumos', 'Otros', 'Egreso'];
}

export function staffMatchesRubro(
  member: Pick<StaffMember, 'role' | 'active'>,
  rubro: ServiceCategory
): boolean {
  if (!member.active) return false;
  return getRoleRubros(member.role).includes(rubro);
}

export function getStaffOptionsForRubro(
  staff: StaffMember[],
  rubro?: ServiceCategory | null
): StaffMember[] {
  const active = staff.filter((m) => m.active);
  if (!rubro) {
    return [
      ...active.filter((m) => m.role !== 'admin'),
      ...active.filter((m) => m.role === 'admin'),
    ];
  }

  const specialists = active.filter(
    (m) => m.role !== 'admin' && getRoleRubros(m.role).includes(rubro)
  );
  const admins = active.filter((m) => m.role === 'admin');
  return specialists.length > 0 ? [...specialists, ...admins] : admins;
}

export function filterSnapshotForUser(
  snapshot: StudioSnapshot,
  user: StudioUser
): StudioSnapshot {
  if (isAdmin(user)) {
    return snapshot;
  }

  const allowedRubros = getAllowedRubros(user);
  const allServiceMap = new Map(snapshot.services.map((s) => [s.id, s]));
  const staffByName = new Map(
    snapshot.staff.map((m) => [m.displayName, m])
  );

  const services = snapshot.services.filter((srv) =>
    canAccessService(user, srv)
  );
  const appointments = snapshot.appointments.filter((apt) =>
    canAccessAppointment(user, apt, allServiceMap, staffByName)
  );
  const staff = snapshot.staff.filter(
    (member) =>
      member.active &&
      getRoleRubros(member.role).some((r) => allowedRubros.includes(r))
  );
  const professionals = staff.map((m) => m.displayName);
  const allowedProfLower = new Set(
    professionals.map((name) => name.trim().toLowerCase())
  );
  allowedProfLower.add(user.displayName.trim().toLowerCase());

  const blockedDates = (snapshot.blockedDates ?? []).filter(
    (b) =>
      !b.professional ||
      allowedProfLower.has(b.professional.trim().toLowerCase())
  );

  return {
    professionals,
    staff,
    services,
    clients: snapshot.clients,
    appointments,
    transactions: [],
    schedule: snapshot.schedule,
    blockedDates,
  };
}
