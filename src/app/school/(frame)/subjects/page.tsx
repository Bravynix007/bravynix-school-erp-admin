import type { Metadata } from 'next';
import { SubjectsScreen } from '@/features/school/subjects/subjects-screen';

export const metadata: Metadata = { title: 'Subjects' };

export default function Page() {
  return <SubjectsScreen />;
}
