'use client';

import { useWords } from '@/words/words';
import { AdminStudentPage, TeacherStudentPage, type SubpageStudent } from '../students/student-subpage';
import { StudentCalendar } from './student-calendar';

const calendar = (student: SubpageStudent) => (
  <StudentCalendar studentId={student.id} institutionId={student.institutionId} />
);

/** School setup → Students → a student's attendance, for Owners and Institution Admins. */
export function StudentAttendanceScreen() {
  const t = useWords();
  return <AdminStudentPage title={t('attendanceTitle')}>{calendar}</AdminStudentPage>;
}

/** My students → a student's attendance, for their teacher. */
export function ClassroomAttendanceScreen() {
  const t = useWords();
  return <TeacherStudentPage title={t('attendanceTitle')}>{calendar}</TeacherStudentPage>;
}
