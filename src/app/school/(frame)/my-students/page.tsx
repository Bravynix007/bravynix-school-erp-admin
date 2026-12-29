import type { Metadata } from 'next';
import { ClassroomScreen } from '@/features/school/classroom/classroom-screen';

export const metadata: Metadata = { title: 'My students' };

export default function Page() {
  return <ClassroomScreen />;
}
