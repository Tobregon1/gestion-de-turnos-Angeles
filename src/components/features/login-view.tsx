'use client';

import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { RoleBadge } from '@/components/ui/badges';
import { Button } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { DEFAULT_USER_ACCOUNTS } from '@/lib/seed-data';
import { loginInputSchema } from '@/lib/validators';
import { useStudioStore } from '@/store/studio-store';

const INPUT_CLASS =
  'w-full pl-11 pr-4 py-3 rounded-2xl bg-beige-50/70 border border-beige-200 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-blush-300 focus:bg-white transition-colors';

const DEMO_QUICK_ACCOUNTS = DEFAULT_USER_ACCOUNTS;

export function LoginView() {
  const login = useStudioStore((s) => s.login);
  const storageMode = useStudioStore((s) => s.storageMode);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = loginInputSchema.safeParse({ username, password });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisá tus datos');
      return;
    }

    setSubmitting(true);
    try {
      const result = await login(parsed.data);
      if (!result.ok) {
        setFormError(result.error ?? 'Usuario o contraseña incorrectos');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = (demoUsername: string, demoPassword: string) => {
    setUsername(demoUsername);
    setPassword(demoPassword);
    setFormError(null);
  };

  return (
    <div className="min-h-screen bg-beige-50 flex flex-col items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      {/* Acentos suaves de fondo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-blush-100/50 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-beige-200/50 blur-3xl"
      />

      <div className="w-full max-w-md relative z-10 space-y-5 view-fade-in">
        <div className="bg-white rounded-3xl border border-beige-100 shadow-card overflow-hidden">
          <div className="px-7 pt-8 pb-6 text-center border-b border-beige-100/80 bg-gradient-to-b from-blush-50/40 to-white">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blush-50 to-blush-100 border border-blush-200/70 flex items-center justify-center text-blush-400 shadow-xs mx-auto mb-4">
              <Sparkles className="w-7 h-7" />
            </div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink-primary leading-none">
              {BRAND.name}
            </h1>
            <p className="text-xs uppercase tracking-widest text-ink-secondary mt-2">
              {BRAND.subtitle}
            </p>
            <p className="inline-flex items-center justify-center gap-1 text-[11px] text-ink-muted mt-2">
              <MapPin className="w-3 h-3 text-blush-400 shrink-0" />
              <span>{BRAND.address}</span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-7 space-y-4">
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-semibold text-ink-primary">
                Ingresar al sistema
              </h2>
              <p className="text-xs text-ink-secondary">
                Accedé con el usuario y contraseña asignados por la administración.
              </p>
            </div>

            {formError ? (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
              >
                {formError}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5"
              >
                Nombre de usuario
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. Admin, Marlene o Belen"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-ink-secondary uppercase tracking-wider mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            <Button
              type="submit"
              disabled={submitting}
              className="w-full py-3 mt-2"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? 'Verificando...' : 'Iniciar sesión'}</span>
            </Button>
          </form>
        </div>

        {storageMode === 'local' ? (
          <div className="bg-white/90 rounded-3xl p-5 border border-beige-100 shadow-soft space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                Accesos demo (Modo Local)
              </p>
              <span className="text-[11px] text-ink-muted">
                Tocá para completar
              </span>
            </div>
            <div className="space-y-2">
              {DEMO_QUICK_ACCOUNTS.map((acc) => {
                const loginName =
                  acc.username.charAt(0).toUpperCase() + acc.username.slice(1);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleFillDemo(loginName, acc.demoPassword)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-beige-50/80 hover:bg-blush-50/60 border border-beige-100 hover:border-blush-200 transition-colors text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink-primary truncate">
                        {acc.displayName}
                      </p>
                      <p className="text-[11px] text-ink-muted font-mono">
                        {loginName} · {acc.demoPassword}
                      </p>
                    </div>
                    <RoleBadge role={acc.role} />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
