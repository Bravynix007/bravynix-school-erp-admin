import type { Metadata } from 'next';
import { StructureAddScreen } from '@/features/school/fees/structure-add-screen';

export const metadata: Metadata = { title: 'Add Fees' };

export default function Page() {
  return <StructureAddScreen />;
}
