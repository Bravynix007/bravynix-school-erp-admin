import type { Metadata } from 'next';
import { InstitutionScreen } from '@/features/school/institutions/institution-screen';

export const metadata: Metadata = { title: 'Institution' };

export default function Page() {
  return <InstitutionScreen />;
}
