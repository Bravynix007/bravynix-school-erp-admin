'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { currentYearKey } from '../academic-years/use-academic-years';
import { classesKey } from '../classes/use-classes';
import { STAFF_KEY } from '../staff/use-staff';
import { SUBJECTS_KEY } from '../subjects/use-subjects';
import { examPapersApi } from './exam-papers-api';
import type { ExamPaper, PaperDetails } from './types';
import { examsKey } from './use-exams';

const papersKey = (examId: string) => ['school', 'exam-papers', examId] as const;

/** Refusals that say something the form offered has since been closed, removed or blocked. */
const WITHDRAWN = new Set(['REFERENCE_INACTIVE', 'STAFF_BLOCKED', 'STAFF_NOT_AT_INSTITUTION']);

/**
 * EXM-05; `sectionId` is empty for every section's papers. One read serves every choice of section, so a filter that
 * changes by itself, when its section is closed, does not send the list back to loading and close what is open over it.
 */
export function useExamPapers(examId: string, sectionId = '') {
  return useQuery({
    queryKey: papersKey(examId),
    queryFn: () => examPapersApi.list(examId),
    select: (papers) => (sectionId ? papers.filter((paper) => paper.sectionId === sectionId) : papers),
  });
}

/**
 * A change to a datesheet. However it ends, its papers are read again, which finds them out of date. When something
 * offered was withdrawn, what is offered is read again too.
 */
function usePaperWrite<V>(institutionId: string, examId: string, write: (variables: V) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: (_, error) => {
      const withdrawn = error instanceof ApiError && WITHDRAWN.has(error.code);
      // The teachers offered are kept under the staff.
      const offered = [classesKey(institutionId), currentYearKey(institutionId), SUBJECTS_KEY, STAFF_KEY];
      // Not found may be the exam itself, taken out meanwhile; a day refused as outside it says its days have moved.
      const examChanged =
        error instanceof ApiError &&
        (error.code === 'NOT_FOUND' || error.fieldErrors.some((one) => one.field === 'examDate'));
      const stale = [
        papersKey(examId),
        ...(examChanged ? [examsKey(institutionId)] : []),
        ...(withdrawn ? offered : []),
      ];
      return Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

/** EXM-06, or EXM-07 when `paper` is given. */
export const useSavePaper = (institutionId: string, examId: string) =>
  usePaperWrite(
    institutionId,
    examId,
    (input: { paper?: ExamPaper; sectionId: string; subjectId: string; details: PaperDetails }) =>
      input.paper
        ? examPapersApi.change(input.paper, input.details)
        : examPapersApi.add(examId, input.sectionId, input.subjectId, input.details),
  );

/** EXM-08. */
export const useRemovePaper = (institutionId: string, examId: string) =>
  usePaperWrite(institutionId, examId, (paper: ExamPaper) => examPapersApi.remove(paper.id));

/**
 * EXM-09. The exams are read again however it ends, as they say whether the datesheet is out; so are the papers, which
 * a refusal may find gone.
 */
export function usePublishDatesheet(institutionId: string, examId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => examPapersApi.publish(examId),
    onSettled: () =>
      Promise.all(
        [examsKey(institutionId), papersKey(examId)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });
}
