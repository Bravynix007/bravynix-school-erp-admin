import type { Metadata } from 'next';
import { SectionTimetableScreen } from '@/features/school/timetable/section-timetable-screen';

export const metadata: Metadata = { title: 'Timetable' };

export default function Page() {
  return <SectionTimetableScreen />;
}
