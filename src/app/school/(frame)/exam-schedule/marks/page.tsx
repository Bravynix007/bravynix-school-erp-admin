import type { Metadata } from 'next';
import { MarksScreen } from '@/features/school/exams/marks-screen';

export const metadata: Metadata = { title: 'Marks' };

export default function MarksPage() {
  return <MarksScreen />;
}
