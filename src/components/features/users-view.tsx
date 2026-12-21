'use client';

import {
  ArrowLeft,
  Pencil,
  Power,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users as UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { CategoryBadge, RoleBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { getInitials } from '@/lib/formatters';
import {
  canManageUsers,
  getDefaultHomeRoute,
  getRoleRubros,
  getUserRoleShortLabel,
} from '@/lib/permissions';
import { useStudioStore } from '@/store/studio-store';
import type { UserRole } from '@/types/studio';

const ROLE_FILTERS: Array<'Todos' | UserRole> = [
  'Todos',
  'admin',
  'manicurista',
  'peluquera',
  'ambos',
];

export function UsersView() {
  const currentUser = useStudioStore((s) => s.currentUser);
  const users = useStudioStore((s) => s.users);
  const openUserModal = useStudioStore((s) => s.openUserModal);
  const toggleUserActive = useStudioStore((s) => s.toggleUserActive);
  const deleteUser = useStudioStore((s) => s.deleteUser);
  const openConfirmModal = useStudioStore((s) => s.openConfirmModal);

  const [roleFilter, setRoleFilter] = useState<'Todos' | UserRole>('Todos');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const stats = useMemo(() => {
    let activeCount = 0;
    let manicuraCount = 0;
    let peluqueriaCount = 0;

    for (const u of users) {
      if (u.active) activeCount++;
      if (u.role === 'manicurista' || u.role === 'ambos') manicuraCount++;
      if (u.role === 'peluquera' || u.role === 'ambos') peluqueriaCount++;
    }

    return {
      total: users.length,
      activeCount,
      manicuraCount,
      peluqueriaCount,
    };
  }, [users]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'Todos' || u.role === roleFilter;
      const matchQuery =
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [users, roleFilter, deferredQuery]);

  if (!canManageUsers(currentUser)) {
    return (
      <div className="bg-white rounded-3xl p-10 sm:p-12 border border-beige-100 shadow-soft text-center max-w-lg mx-auto space-y-4 view-fade-in">
        <div className="w-14 h-14 rounded-2xl bg-blush-50 text-blush-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h3 className="font-serif text-xl font-semibold text-ink-primary">
          Sección exclusiva de Administración
        </h3>
        <p className="text-sm text-ink-secondary">
          Solo las cuentas con rol Admin pueden crear usuarios, cambiar
          contraseñas o asignar rubros.
        </p>
        <div className="pt-2">
          <Link
            href={getDefaultHomeRoute(currentUser)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-blush-300 hover:bg-blush-400 text-white text-sm font-semibold transition-colors shadow-blush"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Agenda y Turnos</span>
          </Link>
        </div>
      </div>
    );
  }

  const handleDelete = (userId: string, username: string) => {
    openConfirmModal(
      'Eliminar usuario',
      `¿Seguro que querés eliminar la cuenta @${username}? Ya no podrá iniciar sesión en el sistema.`,
      () => deleteUser(userId)
    );
  };

  return (
    <div className="space-y-6 view-fade-in">
      {/* KPIs del equipo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft">
          <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
            Total Usuarios
          </p>
          <p className="font-serif text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            {stats.activeCount} activos
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft">
          <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
            Administradoras
          </p>
          <p className="font-serif text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {users.filter((u) => u.role === 'admin').length}
          </p>
          <p className="text-xs text-ink-muted mt-1">Acceso total</p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft">
          <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
            Manicuristas
          </p>
          <p className="font-serif text-3xl font-semibold text-blush-400 mt-1.5 tabular-nums">
            {stats.manicuraCount}
          </p>
          <p className="text-xs text-ink-muted mt-1">Sección Manicura</p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-beige-100 shadow-soft">
          <p className="text-xs font-medium text-ink-secondary uppercase tracking-wider">
            Peluqueras
          </p>
          <p className="font-serif text-3xl font-semibold text-ink-primary mt-1.5 tabular-nums">
            {stats.peluqueriaCount}
          </p>
          <p className="text-xs text-ink-muted mt-1">Sección Peluquería</p>
        </div>
      </div>

      {/* Barra de búsqueda, filtro de rol y creación */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-beige-100 shadow-soft flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o @usuario..."
              className="w-full pl-11 pr-4 py-2 rounded-2xl bg-beige-50 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors"
            />
          </div>

          <div className="inline-flex flex-wrap bg-beige-50 p-1 rounded-2xl border border-beige-100">
            {ROLE_FILTERS.map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  roleFilter === rf
                    ? 'bg-white text-ink-primary shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {rf === 'Todos' ? 'Todos' : getUserRoleShortLabel(rf)}
              </button>
            ))}
          </div>
        </div>

        <Button onClick={() => openUserModal()}>
          <UserPlus className="w-4 h-4" />
          <span>Nuevo Usuario</span>
        </Button>
      </div>

      {/* Listado de usuarios */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 border border-beige-100 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-beige-50 text-ink-muted flex items-center justify-center mx-auto">
            <UsersIcon className="w-6 h-6" />
          </div>
          <p className="text-sm text-ink-secondary">
            No se encontraron usuarios con ese criterio.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((user) => {
            const isSelf = currentUser?.id === user.id;
            const rubros = getRoleRubros(user.role);

            return (
              <div
                key={user.id}
                className={`bg-white rounded-3xl p-6 border shadow-soft transition-colors space-y-4 ${
                  user.active
                    ? 'border-beige-100 hover:border-blush-200'
                    : 'border-beige-200/80 opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl font-serif font-semibold text-base flex items-center justify-center border shrink-0 ${
                        user.role === 'admin'
                          ? 'bg-ink-primary text-beige-50 border-ink-primary'
                          : 'bg-blush-50 text-blush-400 border-blush-100'
                      }`}
                    >
                      {getInitials(user.displayName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-serif text-lg font-semibold text-ink-primary leading-tight truncate">
                          {user.displayName}
                        </h4>
                        {isSelf ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                            Tu cuenta
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-ink-muted font-mono mt-0.5 truncate">
                        @{user.username}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Editar usuario y contraseña"
                      aria-label={`Editar a ${user.displayName}`}
                      onClick={() => openUserModal(user.id)}
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isSelf}
                      title={
                        isSelf
                          ? 'No podés desactivar tu propia cuenta'
                          : user.active
                            ? 'Desactivar acceso'
                            : 'Reactivar acceso'
                      }
                      aria-label={
                        user.active
                          ? `Desactivar a ${user.displayName}`
                          : `Activar a ${user.displayName}`
                      }
                      onClick={() => void toggleUserActive(user)}
                    >
                      <Power
                        className={`w-4 h-4 ${
                          user.active ? 'text-emerald-600' : 'text-ink-muted'
                        }`}
                      />
                    </Button>
                    <Button
                      variant="danger"
                      size="icon"
                      disabled={isSelf}
                      title={
                        isSelf
                          ? 'No podés eliminar tu propia cuenta'
                          : 'Eliminar usuario'
                      }
                      aria-label={`Eliminar a ${user.displayName}`}
                      onClick={() => handleDelete(user.id, user.username)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-beige-100">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <RoleBadge role={user.role} />
                    {rubros.map((rubro) => (
                      <CategoryBadge key={rubro} category={rubro} />
                    ))}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      user.active
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                        : 'bg-beige-100 text-ink-muted border-beige-200'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        user.active ? 'bg-emerald-500' : 'bg-ink-muted'
                      }`}
                    />
                    {user.active ? 'Activo' : 'Inactivo'}
                  </span>
                </div>

                {user.role === 'admin' ? (
                  <p className="text-[11px] text-ink-secondary flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blush-400 shrink-0" />
                    <span>
                      Acceso total a Manicura, Peluquería, Caja general y gestión
                      de usuarios.
                    </span>
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
