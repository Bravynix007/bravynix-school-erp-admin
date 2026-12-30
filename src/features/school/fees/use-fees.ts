'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { uploadDocument } from '@/lib/files/upload-picture';
import { currentYearKey, yearsKey } from '../academic-years/use-academic-years';
import { classesKey } from '../classes/use-classes';
import { feesApi, type FeeSummaryQuery } from './fees-api';
import type { FeeAccount, FeeScope, FeeStructureChange, FeeTab, NewFeeStructure, NewPayment } from './types';

/**
 * Everything read of an Institution's fees. A list is of the current year unless a year is chosen, and money changes
 * under other screens too (an admission, a move), so each is read again on every visit.
 */
export const feesKey = (institutionId: string) => [...currentYearKey(institutionId), 'fees'] as const;
const fresh = { staleTime: 0, refetchOnMount: 'always' } as const;

/** FEE-01. */
export function useApplyingStructure(scope: FeeScope) {
  return useQuery({
    queryKey: [...feesKey(scope.institutionId), 'applying', scope],
    queryFn: () => feesApi.applying(scope),
    ...fresh,
  });
}

/** FEE-03, for the form that changes it. */
export function useFeeStructure(institutionId: string, id: string) {
  return useQuery({
    queryKey: [...feesKey(institutionId), 'structure', id],
    queryFn: () => feesApi.structure(id),
    ...fresh,
  });
}

/** A receipt's PDF is drawn a few seconds after its payment: the account is looked at again this often, this long. */
const PDF_LOOK_MS = 3000;
const PDF_LOOKS = 20;

/**
 * FEE-07. While a receipt has no PDF yet, the account is read again, so that Download comes on by itself. The looking
 * ends after a minute, or with a look that fails.
 */
export function useFeeAccount(institutionId: string, studentId: string, academicYearId: string) {
  // The receipts waited for, and how many reads there had been when the wait for them began.
  const wait = useRef({ receipts: '', since: 0 });
  return useQuery({
    queryKey: [...feesKey(institutionId), 'account', studentId, academicYearId],
    queryFn: () => feesApi.account(studentId, academicYearId),
    refetchInterval: ({ state }) => {
      const receipts = (state.data?.account?.receipts ?? [])
        .filter((receipt) => !receipt.isPdfReady)
        .map((receipt) => receipt.id)
        .join();
      if (receipts === '' || state.error) return false;
      if (wait.current.receipts !== receipts) wait.current = { receipts, since: state.dataUpdateCount };
      return state.dataUpdateCount - wait.current.since < PDF_LOOKS ? PDF_LOOK_MS : false;
    },
    ...fresh,
  });
}

/** A change to an account's money. Everything of fees is read again however it ends: a refusal too may mean that
 * the account is not as it was read. */
function useMoneyWrite<V, R>(institutionId: string, write: (input: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: feesKey(institutionId) }),
  });
}

/** FEE-12. */
export function useRecordPayment(institutionId: string) {
  return useMoneyWrite(institutionId, ({ accountId, body, key }: PaymentToRecord) =>
    feesApi.pay(accountId, body, key),
  );
}

/**
 * FEE-08 to FEE-11: `change` is the request to make. It answers the whole account, which is kept as read, so the page
 * shows it with its new version even when reading again fails.
 */
export function useAdjustAccount(institutionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: () => Promise<FeeAccount>) => change(),
    onSuccess: async (changed) => {
      const accounts = { queryKey: [...feesKey(institutionId), 'account'] };
      // A read on its way started before the change, and would put the old account back.
      await queryClient.cancelQueries(accounts);
      queryClient.setQueriesData<FeeTab>(accounts, (held) =>
        held?.account?.id === changed.id ? { ...held, account: changed } : held,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: feesKey(institutionId) }),
  });
}

/** FEE-14. */
export function useCancelReceipt(institutionId: string) {
  return useMoneyWrite(institutionId, ({ receiptId, reason }: { receiptId: string; reason: string }) =>
    feesApi.cancel(receiptId, reason),
  );
}

interface PaymentToRecord {
  accountId: string;
  body: NewPayment;
  key: string;
}

/** FIL-01 purpose 7, the proof of a fee payment (API design 15.2). */
const FEE_PAYMENT_PROOF = 7;

/** Sends the proof chosen, and answers with the file's ID. */
export function useProofUpload(institutionId: string) {
  return useMutation({
    mutationFn: (file: File) => uploadDocument({ purpose: FEE_PAYMENT_PROOF, institutionId }, file),
  });
}

/** FEE-15, asked for when a receipt is downloaded, as the link lasts minutes. */
export function useReceiptLink() {
  return useMutation({ mutationFn: feesApi.receiptLink });
}

/** FEE-06. The page before stays on screen, dimmed, while the next one or another status is read. */
const summaryQuery = (query: FeeSummaryQuery) => ({
  queryKey: [...feesKey(query.institutionId), 'summary', query],
  queryFn: () => feesApi.summary(query),
  placeholderData: keepPreviousData,
  ...fresh,
});

/** The tiles of a class or section: the first page of everyone, which the list itself starts from. */
export function useFeeSummary(scope: FeeScope, limit: number) {
  return useQuery({ ...summaryQuery({ ...scope, page: 1, limit }), select: (answer) => answer.summary });
}

/** One page of the students, of everyone or of one payment status. */
export function useFeeStudents(query: FeeSummaryQuery) {
  return useQuery({ ...summaryQuery(query), select: (answer) => answer.students });
}

/** The refusals that say a year, class or section on screen is not there any more. */
const CHOICE_GONE = new Set(['NOT_FOUND', 'REFERENCE_INACTIVE', 'SECTION_NOT_IN_CLASS']);

/** After such a refusal the years, classes and sections are read anew, so that what is gone is not offered again. */
export function useRereadChoices(institutionId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    async (error: unknown) => {
      if (!(error instanceof ApiError && CHOICE_GONE.has(error.code))) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: yearsKey(institutionId) }),
        queryClient.invalidateQueries({ queryKey: classesKey(institutionId) }),
      ]);
    },
    [queryClient, institutionId],
  );
}

/** A change to the structures. Everything is read again however it ends: the accounts follow the structure. */
function useStructureWrite<V, R>(
  institutionId: string,
  write: (input: V) => Promise<R>,
  onError?: (error: unknown) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: feesKey(institutionId) }),
  });
}

/** FEE-02, or FEE-04 when a structure's `id` is given. */
export function useSaveStructure(institutionId: string) {
  const reread = useRereadChoices(institutionId);
  return useStructureWrite(
    institutionId,
    (input: { body: NewFeeStructure } | { id: string; change: FeeStructureChange }) =>
      'body' in input ? feesApi.add(input.body) : feesApi.change(input.id, input.change),
    // The form stays open over its choices.
    (error) => void reread(error),
  );
}

/**
 * FEE-05. The choices are not read again here: one of them gone would take the question and its words with it, so
 * that waits until the question is closed.
 */
export function useDeleteStructure(institutionId: string) {
  return useStructureWrite(institutionId, (id: string) => feesApi.deactivate(id));
}
