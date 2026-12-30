import type { Metadata } from 'next';
import { StructureEditScreen } from '@/features/school/fees/structure-edit-screen';

export const metadata: Metadata = { title: 'Edit Fees' };

export default function Page() {
  return <StructureEditScreen />;
}
