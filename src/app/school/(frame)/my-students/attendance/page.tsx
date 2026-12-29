import type { Metadata } from 'next';
import { ClassroomAttendanceScreen } from '@/features/school/attendance/student-attendance-screen';

export const metadata: Metadata = { title: 'Attendance' };

export default function Page() {
  return <ClassroomAttendanceScreen />;
}
