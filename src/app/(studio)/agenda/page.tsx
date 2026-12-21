import type { Metadata } from 'next';
import { AgendaView } from '@/components/features/agenda-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Agenda y Turnos — ${BRAND.name}`,
};

export default function AgendaPage() {
  return <AgendaView />;
}
