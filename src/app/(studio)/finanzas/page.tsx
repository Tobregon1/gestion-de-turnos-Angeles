import type { Metadata } from 'next';
import { FinancesView } from '@/components/features/finances-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Caja y Finanzas — ${BRAND.name}`,
};

export default function FinancesPage() {
  return <FinancesView />;
}
