'use client';

import { Eye, EyeOff, Shield } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CategoryBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { ROLE_OPTIONS } from '@/lib/permissions';
import {
  createUserInputSchema,
  updateUserInputSchema,
} from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';
import type { StudioUser, UserRole } from '@/types/studio';

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';
const LABEL_CLASS =
  'block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5';

function UserModalForm({
  editing,
  onClose,
}: {
  editing: StudioUser | null;
  onClose: () => void;
}) {
  const currentUser = useStudioStore((s) => s.currentUser);
  const saveUser = useStudioStore((s) => s.saveUser);

  const isEditingSelf = Boolean(editing && currentUser?.id === editing.id);

  const [displayName, setDisplayName] = useState(editing?.displayName ?? '');
  const [username, setUsername] = useState(editing?.username ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>(editing?.role ?? 'manicurista');
  const [active, setActive] = useState<boolean>(editing?.active ?? true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const payload = {
      displayName,
      username,
      password,
      role,
      active,
    };

    const parsed = editing
      ? updateUserInputSchema.safeParse(payload)
      : createUserInputSchema.safeParse(payload);

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá los campos');
      return;
    }

    setSubmitting(true);
    try {
      await saveUser(parsed.data, editing?.id ?? null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      {formError ? (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="usr-display-name" className={LABEL_CLASS}>
            Nombre visible *
          </label>
          <input
            id="usr-display-name"
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Ej: Martina (Manicura)"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="usr-username" className={LABEL_CLASS}>
            Nombre de usuario *
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ink-muted select-none">
              @
            </span>
            <input
              id="usr-username"
              type="text"
              required
              autoCapitalize="none"
              autoCorrect="off"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="martina"
              className={`${INPUT_CLASS} pl-8`}
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="usr-password" className={LABEL_CLASS}>
          {editing ? 'Nueva contraseña (opcional)' : 'Contraseña *'}
        </label>
        <div className="relative">
          <input
            id="usr-password"
            type={showPassword ? 'text' : 'password'}
            required={!editing}
            minLength={editing ? undefined : 4}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              editing
                ? 'Dejá vacío para mantener la contraseña actual'
                : 'Mínimo 4 caracteres'
            }
            className={`${INPUT_CLASS} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
            }
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-ink-muted hover:text-ink-primary hover:bg-beige-100/70 transition-colors"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      <div>
        <span className={LABEL_CLASS}>Rol y sección asignada *</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ROLE_OPTIONS.map((opt) => {
            const selected = role === opt.role;
            const disabled = isEditingSelf && opt.role !== 'admin';
            return (
              <label
                key={opt.role}
                className={`p-3.5 rounded-2xl border transition-colors flex flex-col gap-1.5 ${
                  disabled
                    ? 'opacity-50 cursor-not-allowed border-beige-100 bg-beige-50/40'
                    : selected
                      ? 'cursor-pointer border-blush-300 bg-blush-50/50'
                      : 'cursor-pointer border-beige-200 hover:border-blush-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
                    <input
                      type="radio"
                      name="userRole"
                      value={opt.role}
                      checked={selected}
                      disabled={disabled}
                      onChange={() => setRole(opt.role)}
                      className="accent-[#E598B2]"
                    />
                    {opt.role === 'admin' ? (
                      <Shield className="w-3.5 h-3.5 text-ink-primary" />
                    ) : null}
                    <span>{opt.label}</span>
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary leading-snug">
                  {opt.description}
                </p>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {opt.rubros.map((rubro) => (
                    <CategoryBadge key={rubro} category={rubro} />
                  ))}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      <label
        className={`flex items-center justify-between p-3.5 rounded-2xl border border-beige-100 bg-beige-50/60 ${
          isEditingSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <div>
          <p className="text-xs font-semibold text-ink-primary">
            Cuenta activa
          </p>
          <p className="text-[11px] text-ink-secondary">
            {isEditingSelf
              ? 'No podés desactivar tu propia cuenta mientras estás conectada.'
              : 'Si la desactivás, no podrá iniciar sesión pero se mantiene el historial.'}
          </p>
        </div>
        <input
          type="checkbox"
          checked={active}
          disabled={isEditingSelf}
          onChange={(e) => setActive(e.target.checked)}
          className="w-4 h-4 accent-[#E598B2]"
        />
      </label>

      <div className="pt-3 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="px-6">
          {submitting
            ? 'Guardando...'
            : editing
              ? 'Guardar Cambios'
              : 'Crear Usuario'}
        </Button>
      </div>
    </form>
  );
}

export function UserModal() {
  const modal = useStudioStore((s) => s.userModal);
  const close = useStudioStore((s) => s.closeUserModal);
  const users = useStudioStore((s) => s.users);

  const editing = modal.editingId
    ? users.find((u) => u.id === modal.editingId) ?? null
    : null;

  return (
    <Modal
      open={modal.open}
      onClose={close}
      title={editing ? 'Editar Usuario' : 'Nuevo Usuario'}
      subtitle="Asigná credenciales de acceso y rol por rubro"
      maxWidthClass="max-w-xl"
    >
      {modal.open ? (
        <UserModalForm
          key={editing?.id ?? 'new'}
          editing={editing}
          onClose={close}
        />
      ) : null}
    </Modal>
  );
}
