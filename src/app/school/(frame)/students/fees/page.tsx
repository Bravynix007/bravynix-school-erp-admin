import type { Metadata } from 'next';
import { StudentFeesScreen } from '@/features/school/fees/student-fees-screen';

export const metadata: Metadata = { title: 'Fees' };

export default function Page() {
  return <StudentFeesScreen />;
}
