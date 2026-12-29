import type { Metadata } from 'next';
import { ClassroomStudentScreen } from '@/features/school/classroom/classroom-student-screen';

export const metadata: Metadata = { title: 'Student' };

export default function Page() {
  return <ClassroomStudentScreen />;
}
