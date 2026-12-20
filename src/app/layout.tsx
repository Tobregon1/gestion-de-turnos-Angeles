import type { Metadata } from 'next';
import { Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import { StudioShell } from '@/components/layout/studio-shell';
import { isDatabaseConfigured } from '@/db';
import { fetchStudioSnapshot } from '@/db/queries';
import { getSessionUser } from '@/lib/api-helpers';
import { BRAND } from '@/lib/brand';
import type {
  StorageMode,
  StudioSnapshot,
  StudioUser,
} from '@/types/studio';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-playfair',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: BRAND.fullTitle,
  description: BRAND.description,
};

async function resolveInitialStudioState(): Promise<{
  storageMode: StorageMode;
  initialUser: StudioUser | null;
  initialData: StudioSnapshot | null;
}> {
  if (!isDatabaseConfigured()) {
    return { storageMode: 'local', initialUser: null, initialData: null };
  }

  try {
    const initialUser = await getSessionUser();
    if (!initialUser) {
      return { storageMode: 'postgres', initialUser: null, initialData: null };
    }

    const initialData = await fetchStudioSnapshot(initialUser);
    return { storageMode: 'postgres', initialUser, initialData };
  } catch (error) {
    console.warn(
      `[${BRAND.name}] DATABASE_URL configurada pero no se pudo consultar PostgreSQL; iniciando en modo local:`,
      error
    );
    return { storageMode: 'local', initialUser: null, initialData: null };
  }
}

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { storageMode, initialUser, initialData } =
    await resolveInitialStudioState();

  return (
    <html lang="es-AR" className={`${playfair.variable} ${jakarta.variable}`}>
      <body className="antialiased">
        <StudioShell
          storageMode={storageMode}
          initialUser={initialUser}
          initialData={initialData}
        >
          {children}
        </StudioShell>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: '#FFFFFF',
              color: '#3A3232',
              border: '1px solid #F3BFD5',
              borderRadius: '1rem',
              boxShadow: '0 8px 30px -4px rgba(58, 50, 50, 0.08)',
              fontFamily: 'var(--font-jakarta), sans-serif',
            },
          }}
        />
      </body>
    </html>
  );
}
