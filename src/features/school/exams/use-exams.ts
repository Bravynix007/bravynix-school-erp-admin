'use client';

import { useQuery } from '@tanstack/react-query';
import { currentYearKey } from '../academic-years/use-academic-years';
import { useListChange } from '../use-list-change';
import { examsApi } from './exams-api';
import type { Exam, ExamFields } from './types';

/** Every year's list of an Institution, so that a change is seen in whichever is opened next. */
export const examsKey = (institutionId: string) => [...currentYearKey(institutionId), 'exams'] as const;

/** EXM-01; `academicYearId` is empty for the current year. */
export function useExams(institutionId: string, academicYearId: string) {
  return useQuery({
    queryKey: [...examsKey(institutionId), academicYearId],
    queryFn: () => examsApi.list(institutionId, academicYearId || undefined),
  });
}

/** EXM-02, or EXM-03 when `exam` is given. */
export function useSaveExam(institutionId: string) {
  return useListChange(
    examsKey(institutionId),
    ({ exam, academicYearId, fields }: { exam?: Exam; academicYearId?: string; fields: ExamFields }) =>
      exam ? examsApi.update(exam, fields) : examsApi.create(institutionId, academicYearId, fields),
  );
}

/** EXM-04. */
export function useDeactivateExam(institutionId: string) {
  return useListChange(examsKey(institutionId), (exam: Exam) => examsApi.deactivate(exam.id));
}
