import { CLASSES_KEY } from '../classes/use-classes';
import type { ImportKind } from '../imports/types';
import { STUDENTS_KEY } from './use-students';

/** The students of a CSV file (IMP-01, IMP-02). Its columns are the server's, in the sample's order. */
export const STUDENT_IMPORT: ImportKind = {
  type: 1,
  template: 'students',
  title: 'importStudentsTitle',
  list: '/school/students',
  listTitle: 'studentsTitle',
  forYear: true,
  columns: [
    { name: 'Name', required: true, help: 'importColStudentName' },
    { name: 'RollNumber', required: true, help: 'importColRollNumber' },
    { name: 'Class', required: true, help: 'importColClass' },
    { name: 'Section', required: true, help: 'importColSection' },
    { name: 'GuardianName', required: true, help: 'importColGuardianName' },
    { name: 'GuardianPhone', required: true, help: 'importColGuardianPhone' },
    { name: 'GuardianEmail', required: true, help: 'importColGuardianEmail' },
  ],
  addingTitle: 'importAddingStudentsTitle',
  leave: 'importStudentsLeave',
  addAll: (t, count) => t('importAddStudents', { count }),
  done: (t, imported, skipped) => t('importStudentsDone', { imported, skipped }),
  stopped: (t, imported, skipped) => t('importStudentsStopped', { imported, skipped }),
  changes: [STUDENTS_KEY, CLASSES_KEY],
};
