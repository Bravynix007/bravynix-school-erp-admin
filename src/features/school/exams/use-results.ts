'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { resultsApi } from './results-api';
import type { ResultMark } from './types';
import { SHEETS_KEY } from './use-marks';

/** Every section's results, which any write of a result or of marks may change. */
const RESULTS_KEY = ['school', 'results'] as const;

// Papers, marks sheets and grade bands all change what these say, from other pages: read whenever they are opened.

/** EXM-19. */
export function useResults(examId: string, sectionId: string) {
  return useQuery({
    queryKey: [...RESULTS_KEY, examId, sectionId, 'marks'],
    queryFn: () => resultsApi.results(examId, sectionId),
    staleTime: 0,
  });
}

/** EXM-20. */
export function useResultPreview(examId: string, sectionId: string) {
  return useQuery({
    queryKey: [...RESULTS_KEY, examId, sectionId, 'preview'],
    queryFn: () => resultsApi.preview(examId, sectionId),
    staleTime: 0,
  });
}

/** EXM-23; `academicYearId` is empty for the current year. */
export function useStudentResults(studentId: string, academicYearId: string) {
  return useQuery({
    queryKey: ['school', 'student-results', studentId, academicYearId],
    queryFn: () => resultsApi.ofStudent(studentId, academicYearId || undefined),
    staleTime: 0,
  });
}

/** EXM-21. */
export function usePublishResult(examId: string, sectionId: string) {
  return useListChange(RESULTS_KEY, () => resultsApi.publish(examId, sectionId));
}

/** EXM-22. */
export function useWithdrawResult() {
  return useListChange(RESULTS_KEY, ({ publicationId, reason }: { publicationId: string; reason: string }) =>
    resultsApi.withdraw(publicationId, reason),
  );
}

/** A mark to send, with what its paper is marked out of, for what is said if it is refused. */
export type MarkToSave = ResultMark & { maxMarks: number };

/** EXM-18. A first mark on a paper starts its Draft, so the sheets to check change with it. */
export function useSaveStudentMarks(examId: string, studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (marks: MarkToSave[]) =>
      resultsApi.saveStudentMarks(
        examId,
        studentId,
        marks.map(({ examPaperId, isAbsent, obtainedMarks }) => ({ examPaperId, isAbsent, obtainedMarks })),
      ),
    onSettled: () =>
      Promise.all([RESULTS_KEY, SHEETS_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
