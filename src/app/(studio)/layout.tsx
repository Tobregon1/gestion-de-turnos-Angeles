import type { ReactNode } from 'react';
import { StudioShell } from '@/components/layout/studio-shell';
import { isDatabaseConfigured } from '@/db';
import { fetchAuthenticatedStudioState } from '@/db/queries';
import { readSessionPayload } from '@/lib/auth-server';
import { BRAND } from '@/lib/brand';
import type {
  StorageMode,
  StudioSnapshot,
  StudioUser,
} from '@/types/studio';

export const dynamic = 'force-dynamic';

async function resolveInitialStudioState(): Promise<{
  storageMode: StorageMode;
  initialUser: StudioUser | null;
  initialData: StudioSnapshot | null;
}> {
  if (!isDatabaseConfigured()) {
    return { storageMode: 'local', initialUser: null, initialData: null };
  }

  try {
    // Verifica la cookie HMAC sin consultar la DB (~0ms)
    const payload = await readSessionPayload();
    if (!payload) {
      return { storageMode: 'postgres', initialUser: null, initialData: null };
    }

    // 1 único round-trip paralelo a Supabase (en lugar de 2 secuenciales)
    const result = await fetchAuthenticatedStudioState(
      payload.uid,
      payload.role
    );
    if (!result) {
      return { storageMode: 'postgres', initialUser: null, initialData: null };
    }

    return {
      storageMode: 'postgres',
      initialUser: result.user,
      initialData: result.snapshot,
    };
  } catch (error) {
    console.warn(
      `[${BRAND.name}] DATABASE_URL configurada pero no se pudo consultar PostgreSQL; iniciando en modo local:`,
      error
    );
    return { storageMode: 'local', initialUser: null, initialData: null };
  }
}

export default async function StudioLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { storageMode, initialUser, initialData } =
    await resolveInitialStudioState();

  return (
    <StudioShell
      storageMode={storageMode}
      initialUser={initialUser}
      initialData={initialData}
    >
      {children}
    </StudioShell>
  );
}
