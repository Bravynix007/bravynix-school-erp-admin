import type { Metadata } from 'next';
import { ResultsScreen } from '@/features/school/exams/results-screen';

export const metadata: Metadata = { title: 'Exam results' };

export default function ResultsPage() {
  return <ResultsScreen />;
}
