import type { Route } from 'next';
import { backToList, fromList } from '../list-href';

export const studentHref = (id: string) => `/school/students/view?id=${id}` as Route;

export const studentAttendanceHref = (id: string) => `/school/students/attendance?id=${id}` as Route;

export const studentResultsHref = (id: string) => `/school/students/results?id=${id}` as Route;

export const studentFeesHref = (id: string) => `/school/students/fees?id=${id}` as Route;

export const newStudentHref = (institutionId: string, listQuery: string) =>
  fromList('/school/students/new', institutionId, listQuery);

export const importStudentsHref = (institutionId: string, listQuery: string) =>
  fromList('/school/students/import', institutionId, listQuery);

/** The list as it was when a page was opened from it. */
export const backToStudentsHref = (pageQuery: string) => backToList('/school/students', pageQuery);

export const editStudentHref = (id: string) => `/school/students/edit?id=${id}` as Route;
