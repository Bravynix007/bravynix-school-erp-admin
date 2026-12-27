'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { shrinkImage } from '@/lib/files/shrink-image';
import { MAX_FILE_BYTES, uploadFile } from '@/lib/files/upload-file';
import { duesApi, type DueListQuery } from './dues-api';
import type { CancelDueBody, Due, EditDueBody, PayDueBody, PaymentBody, RaiseDueBody } from './types';

export const dueKeys = {
  all: ['dues'] as const,
  list: (query: DueListQuery) => [...dueKeys.all, 'list', query] as const,
  detail: (id: string) => [...dueKeys.all, 'detail', id] as const,
  quotes: () => [...dueKeys.all, 'quote'] as const,
  quote: (institutionId: string, start: string, end: string) =>
    [...dueKeys.quotes(), institutionId, start, end] as const,
};

export function useDueList(query: DueListQuery) {
  return useQuery({
    queryKey: dueKeys.list(query),
    queryFn: () => duesApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useDue(id: string | null) {
  return useQuery({
    queryKey: dueKeys.detail(id ?? ''),
    queryFn: () => duesApi.get(id ?? ''),
    enabled: id !== null,
  });
}

/** The prefill for a period; asked only once the Institution and a period that runs forward are known. */
export function useDueQuote(institutionId: string | null, start: string, end: string, enabled: boolean) {
  return useQuery({
    queryKey: dueKeys.quote(institutionId ?? '', start, end),
    queryFn: () => duesApi.quote(institutionId ?? '', start, end),
    enabled: enabled && institutionId !== null,
  });
}

/**
 * A due write changes the ledger and what each Society owes (PLT-02, PLT-04) and what the dashboard totals (PLT-01),
 * so all three are read again. The due a write answers with is shown at once, so a failed re-read cannot leave the
 * screen saying what was true before it.
 *
 * `rereadWhenLost` is for the writes that send no version: when their answer is lost they may still have been made, and
 * the due is read again to show which.
 */
function useDueWrite<Input>(write: (input: Input) => Promise<Due>, { rereadWhenLost = false } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onError: (error) => {
      // Not awaited: offline, the read waits for the connection, and the write has already failed.
      if (rereadWhenLost && error instanceof ApiError && error.code === 'NETWORK_ERROR') {
        void client.invalidateQueries({ queryKey: dueKeys.all });
      }
      // A note was asked for that the form did not ask for: the students may have changed since its quote was read.
      if (error instanceof ApiError && error.code === 'NOTE_REQUIRED') {
        void client.invalidateQueries({ queryKey: dueKeys.quotes() });
      }
    },
    onSuccess: async (due) => {
      client.setQueryData(dueKeys.detail(due.id), due);
      await Promise.all([
        client.invalidateQueries({ queryKey: dueKeys.all }),
        client.invalidateQueries({ queryKey: ['societies'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export const useRaiseDue = () =>
  useDueWrite(({ body, idempotencyKey }: { body: RaiseDueBody; idempotencyKey: string }) =>
    duesApi.raise(body, idempotencyKey),
  );

export const useEditDue = (id: string) => useDueWrite((body: EditDueBody) => duesApi.edit(id, body));

/** FIL-01 purpose 15, the proof of a platform payment (API design 15.2). */
const PAYMENT_PROOF = 15;

/** The most one side of a proof's picture is stored at: every figure on a screenshot or a slip stays readable. */
export const PROOF_MAX_SIDE = 2560;

/**
 * The proof's picture, limited on its shorter side so that a long scrolling screenshot keeps its width. One still too
 * large to upload, such as a wide photo over 5 MB, is limited on its longer side instead.
 */
async function fittedProof(file: File): Promise<File> {
  const readable = await shrinkImage(file, PROOF_MAX_SIDE, 'shorter');
  return readable.size <= MAX_FILE_BYTES ? readable : shrinkImage(file, PROOF_MAX_SIDE);
}

/** A file chosen as the proof, and the Institution it is uploaded for. */
export interface ChosenProof {
  institutionId: string;
  file: File;
}

async function uploadProof({ institutionId, file }: ChosenProof): Promise<string> {
  const uploaded = await uploadFile({ purpose: PAYMENT_PROOF, institutionId }, await fittedProof(file));
  return uploaded.id;
}

/** PLT-29, with the proof uploaded first when one was chosen. */
export const useMarkDuePaid = (id: string) =>
  useDueWrite(async ({ body, proof }: { body: PayDueBody; proof: ChosenProof | null }) =>
    duesApi.markPaid(id, proof ? { ...body, proofFileId: await uploadProof(proof) } : body),
  );

/** PLT-65: the file becomes the proof of a Paid due, in place of any it has. */
export const useAttachProof = (id: string) =>
  useDueWrite(async (proof: ChosenProof) => duesApi.attachProof(id, await uploadProof(proof)), {
    rereadWhenLost: true,
  });

export const useRemoveProof = (id: string) =>
  useDueWrite(() => duesApi.removeProof(id), { rereadWhenLost: true });

export const useCancelDue = (id: string) => useDueWrite((body: CancelDueBody) => duesApi.cancel(id, body));

export const useCorrectPayment = (id: string) =>
  useDueWrite((body: PaymentBody) => duesApi.correctPayment(id, body));

export const useUndoPayment = (id: string) =>
  useDueWrite((version: number) => duesApi.undoPayment(id, version));

export const useShowProof = (id: string) =>
  useDueWrite((showToSchool: boolean) => duesApi.showProof(id, showToSchool), { rereadWhenLost: true });

export const useWithdrawReceipt = (id: string) =>
  useDueWrite(() => duesApi.withdrawReceipt(id), { rereadWhenLost: true });

export const useIssueReceipt = (id: string) =>
  useDueWrite(() => duesApi.issueReceipt(id), { rereadWhenLost: true });

/** The two files of a Paid due that are opened by link: its proof (PLT-67) and its receipt (PLT-72). */
export type DueFile = 'proof' | 'receipt';

const linksOf = (file: DueFile, id: string) =>
  file === 'proof' ? duesApi.proofLinks(id) : duesApi.receiptLinks(id);

/** The links for Download, asked each time: they last five minutes, and a proof's are recorded. */
export const useFileLinks = (file: DueFile, id: string) =>
  useMutation({ mutationFn: () => linksOf(file, id) });

/**
 * The links for Preview: asked once when the preview opens, and forgotten when it closes. Its key is not under
 * `dueKeys`, so a due write does not ask again.
 */
export const useFilePreview = (file: DueFile, id: string) =>
  useQuery({
    queryKey: ['due-file-preview', file, id],
    queryFn: () => linksOf(file, id),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
