import type { Metadata } from 'next';
import { StudentScreen } from '@/features/school/students/student-screen';

export const metadata: Metadata = { title: 'Student' };

export default function Page() {
  return <StudentScreen />;
}
