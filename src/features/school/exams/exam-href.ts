import type { Route } from 'next';
import type { Exam } from './types';

/** The list of exams on the year of one of them. */
export const examsHref = (academicYearId: string) => `/school/exams?year=${academicYearId}` as Route;

/** The datesheet of one exam. With its Institution and year, as no endpoint reads one exam: it is found in their list. */
export const datesheetHref = (exam: Pick<Exam, 'id' | 'institutionId' | 'academicYearId'>) =>
  `/school/exams/datesheet?institution=${exam.institutionId}&year=${exam.academicYearId}&exam=${exam.id}` as Route;

/** The results of one exam, a section at a time. */
export const resultsHref = (exam: Pick<Exam, 'id' | 'institutionId' | 'academicYearId'>) =>
  `/school/exams/results?institution=${exam.institutionId}&year=${exam.academicYearId}&exam=${exam.id}` as Route;

/** A teacher's papers. */
export const examScheduleHref = '/school/exam-schedule' as Route;

/** The marks sheets an Owner or an Admin checks. */
export const marksVerifyHref = '/school/marks-verify' as Route;

/**
 * The marks of one paper. With its Institution and exam, so that the page can name the subject and the exam, and with
 * the year when it is opened from a datesheet, which is where the way back then leads.
 */
export const marksHref = (institutionId: string, examId: string, paperId: string, yearId?: string) =>
  `/school/exam-schedule/marks?institution=${institutionId}&exam=${examId}&paper=${paperId}${
    yearId ? `&year=${yearId}` : ''
  }` as Route;
