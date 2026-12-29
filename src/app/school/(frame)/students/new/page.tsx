import type { Metadata } from 'next';
import { StudentAddScreen } from '@/features/school/students/student-add-screen';

export const metadata: Metadata = { title: 'Add student' };

export default function Page() {
  return <StudentAddScreen />;
}
