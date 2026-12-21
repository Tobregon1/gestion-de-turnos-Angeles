import type { Metadata } from 'next';
import { ClientsView } from '@/components/features/clients-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Clientas — ${BRAND.name}`,
};

export default function ClientsPage() {
  return <ClientsView />;
}
