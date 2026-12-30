import type { Route } from 'next';
import type { Exam } from './types';

/** The list of exams on the year of one of them. */
export const examsHref = (academicYearId: string) => `/school/exams?year=${academicYearId}` as Route;

/** The datesheet of one exam. With its Institution and year, as no endpoint reads one exam: it is found in their list. */
export const datesheetHref = (exam: Exam) =>
  `/school/exams/datesheet?institution=${exam.institutionId}&year=${exam.academicYearId}&exam=${exam.id}` as Route;
