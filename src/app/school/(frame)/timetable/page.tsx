import type { Metadata } from 'next';
import { TimetableScreen } from '@/features/school/timetable/timetable-screen';

export const metadata: Metadata = { title: 'Timetable' };

export default function Page() {
  return <TimetableScreen />;
}
