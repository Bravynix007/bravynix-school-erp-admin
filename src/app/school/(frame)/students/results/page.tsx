import type { Metadata } from 'next';
import { StudentResultsScreen } from '@/features/school/exams/student-results-screen';

export const metadata: Metadata = { title: 'Exam results' };

export default function Page() {
  return <StudentResultsScreen />;
}
