import type { Metadata } from 'next';
import { ClassroomFeesScreen } from '@/features/school/fees/student-fees-screen';

export const metadata: Metadata = { title: 'Fees' };

export default function Page() {
  return <ClassroomFeesScreen />;
}
