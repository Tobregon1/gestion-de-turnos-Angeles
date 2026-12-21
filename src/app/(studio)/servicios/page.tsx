import type { Metadata } from 'next';
import { ServicesView } from '@/components/features/services-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Servicios y Precios — ${BRAND.name}`,
};

export default function ServicesPage() {
  return <ServicesView />;
}
