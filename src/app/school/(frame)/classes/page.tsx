import type { Metadata } from 'next';
import { ClassesScreen } from '@/features/school/classes/classes-screen';

export const metadata: Metadata = { title: 'Classes' };

export default function Page() {
  return <ClassesScreen />;
}
