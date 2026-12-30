import type { Metadata } from 'next';
import { MyPapersScreen } from '@/features/school/exams/my-papers-screen';

export const metadata: Metadata = { title: 'My papers' };

export default function ExamSchedulePage() {
  return <MyPapersScreen />;
}
