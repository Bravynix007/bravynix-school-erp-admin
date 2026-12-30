'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepAnswer } from '@/lib/api/keep-answer';
import { marksApi } from './marks-api';
import type { MarksLine } from './types';

const sheetKey = (paperId: string) => ['school', 'marks-sheet', paperId] as const;

/** Every list of sheets to check, which any write of a sheet may change. */
export const SHEETS_KEY = ['school', 'marks-sheets'] as const;

/** EXM-17. A list of work that several admins share: read whenever it is opened. */
export function useSheets(institutionId: string, status: number) {
  return useQuery({
    queryKey: [...SHEETS_KEY, institutionId, status],
    queryFn: () => marksApi.sheets(institutionId, status),
    staleTime: 0,
  });
}

/** EXM-10. */
export function useMyPapers(institutionId: string) {
  return useQuery({
    queryKey: ['school', 'my-papers', institutionId],
    queryFn: () => marksApi.myPapers(institutionId),
  });
}

/**
 * EXM-11. It is read when the sheet is opened and when the person asks, never behind their back: the marks on screen
 * were typed over the roll they see.
 */
export function useMarksSheet(paperId: string) {
  return useQuery({
    queryKey: sheetKey(paperId),
    queryFn: () => marksApi.sheet(paperId),
    gcTime: 0,
    staleTime: Infinity,
    // A save that answers after the page is left puts the sheet back in the cache: it is still read on return.
    refetchOnMount: 'always',
  });
}

export interface MarksSave {
  lines: MarksLine[];
  /** The sheet's, once it has one. */
  version: number | undefined;
  /** Save and then submit for checking. */
  submit: boolean;
}

/**
 * EXM-12, and EXM-13 after it when the sheet is submitted. A save that went through before the submit was refused is
 * kept, so the next try sends the new version.
 */
export function useSaveMarks(paperId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ lines, version, submit }: MarksSave) => {
      const saved = await marksApi.save(paperId, lines, version);
      await keepAnswer(queryClient, sheetKey(paperId), saved);
      if (!submit || !saved.sheet) return saved;
      const submitted = await marksApi.submit(saved.sheet.id, saved.sheet.version);
      await keepAnswer(queryClient, sheetKey(paperId), submitted);
      return submitted;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SHEETS_KEY }),
  });
}

/** An admin's step on a sheet: verify and lock it, cancel it, or the Owner's unlock. */
export type MarksStep = { sheetId: string; version: number } & (
  { step: 'lock' } | { step: 'cancel' | 'unlock'; reason: string }
);

/** EXM-15, EXM-16 and EXM-24. */
export function useMarksStep(paperId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (asked: MarksStep) => {
      const answer =
        asked.step === 'lock'
          ? await marksApi.lock(asked.sheetId, asked.version)
          : await marksApi[asked.step](asked.sheetId, asked.version, asked.reason);
      // A cancelled sheet leaves its paper with none, as reading the paper again would say.
      const now = asked.step === 'cancel' ? { ...answer, sheet: null, lines: [] } : answer;
      await keepAnswer(queryClient, sheetKey(paperId), now);
      return now;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: SHEETS_KEY }),
  });
}
