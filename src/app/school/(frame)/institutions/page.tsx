import type { Metadata } from 'next';
import { InstitutionsScreen } from '@/features/school/institutions/institutions-screen';

export const metadata: Metadata = { title: 'Institutions' };

export default function Page() {
  return <InstitutionsScreen />;
}
