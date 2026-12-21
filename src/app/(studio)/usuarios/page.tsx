import type { Metadata } from 'next';
import { UsersView } from '@/components/features/users-view';
import { BRAND } from '@/lib/brand';

export const metadata: Metadata = {
  title: `Usuarios y Roles — ${BRAND.name}`,
};

export default function UsuariosPage() {
  return <UsersView />;
}
