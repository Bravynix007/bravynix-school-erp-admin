import type { Metadata } from 'next';
import { ClassroomResultsScreen } from '@/features/school/exams/student-results-screen';

export const metadata: Metadata = { title: 'Exam results' };

export default function Page() {
  return <ClassroomResultsScreen />;
}
