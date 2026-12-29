import type { Metadata } from 'next';
import { ExamsScreen } from '@/features/school/exams/exams-screen';

export const metadata: Metadata = { title: 'Exams' };

export default function ExamsPage() {
  return <ExamsScreen />;
}
