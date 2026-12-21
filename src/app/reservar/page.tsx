import type { Metadata } from 'next';
import { PublicBookingView } from '@/components/features/public-booking-view';
import { isDatabaseConfigured } from '@/db';
import { fetchPublicBookingCatalog } from '@/db/queries';
import { BRAND } from '@/lib/brand';
import type {
  PublicBookingCatalog,
  PublicBookingMode,
  StorageMode,
} from '@/types/studio';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: `Reservar Turno — ${BRAND.name}`,
  description: `Reservá y gestioná tu turno online en ${BRAND.name} (${BRAND.subtitle}).`,
};

function parseRubroParam(raw?: string): PublicBookingMode | null {
  if (!raw) return null;
  const normalized = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (normalized === 'manicura') return 'Manicura';
  if (normalized === 'peluqueria') return 'Peluquería';
  if (normalized === 'ambas' || normalized === 'ambos' || normalized === 'combo') {
    return 'Ambas';
  }
  return null;
}

export default async function ReservarPage({
  searchParams,
}: {
  searchParams: Promise<{ rubro?: string }>;
}) {
  const params = await searchParams;
  const initialRubro = parseRubroParam(params.rubro);

  let storageMode: StorageMode = 'local';
  let initialCatalog: PublicBookingCatalog | null = null;

  if (isDatabaseConfigured()) {
    try {
      initialCatalog = await fetchPublicBookingCatalog();
      storageMode = 'postgres';
    } catch (error) {
      console.warn(
        `[${BRAND.name}] No se pudo cargar el catálogo público desde PostgreSQL; iniciando en modo local:`,
        error
      );
    }
  }

  return (
    <PublicBookingView
      storageMode={storageMode}
      initialCatalog={initialCatalog}
      initialRubro={initialRubro}
    />
  );
}
