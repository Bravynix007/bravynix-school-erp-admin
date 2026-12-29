import type { Metadata } from 'next';
import { InstitutionEditScreen } from '@/features/school/institutions/institution-edit-screen';

export const metadata: Metadata = { title: 'Edit Institution' };

export default function Page() {
  return <InstitutionEditScreen />;
}
