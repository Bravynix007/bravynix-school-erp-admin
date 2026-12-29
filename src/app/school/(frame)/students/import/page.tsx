import type { Metadata } from 'next';
import { StudentImportScreen } from '@/features/school/students/student-import-screen';

export const metadata: Metadata = { title: 'Upload students' };

export default function Page() {
  return <StudentImportScreen />;
}
