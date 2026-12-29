import type { Metadata } from 'next';
import { StudentAttendanceScreen } from '@/features/school/attendance/student-attendance-screen';

export const metadata: Metadata = { title: 'Attendance' };

export default function Page() {
  return <StudentAttendanceScreen />;
}
