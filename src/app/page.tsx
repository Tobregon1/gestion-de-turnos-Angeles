import type { Metadata } from 'next';
import { DashboardView } from '@/components/features/dashboard-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Panel Principal — ${BRAND.name}`,
};

export default function DashboardPage() {
  return <DashboardView />;
}
