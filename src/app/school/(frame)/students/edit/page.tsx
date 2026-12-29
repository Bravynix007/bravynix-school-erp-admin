import type { Metadata } from 'next';
import { StudentEditScreen } from '@/features/school/students/student-edit-screen';

export const metadata: Metadata = { title: 'Edit student' };

export default function Page() {
  return <StudentEditScreen />;
}
