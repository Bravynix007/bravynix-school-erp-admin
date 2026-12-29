import type { Metadata } from 'next';
import { InstitutionAddScreen } from '@/features/school/institutions/institution-add-screen';

export const metadata: Metadata = { title: 'Add Institution' };

export default function Page() {
  return <InstitutionAddScreen />;
}
