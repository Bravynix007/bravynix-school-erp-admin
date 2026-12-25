'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shrinkImage } from '@/lib/files/shrink-image';
import { uploadFile } from '@/lib/files/upload-file';
import { duesApi, type DueListQuery } from './dues-api';
import type { CancelDueBody, EditDueBody, PayDueBody, RaiseDueBody } from './types';

export const dueKeys = {
  all: ['dues'] as const,
  list: (query: DueListQuery) => [...dueKeys.all, 'list', query] as const,
  detail: (id: string) => [...dueKeys.all, 'detail', id] as const,
  quote: (institutionId: string, start: string, end: string) =>
    [...dueKeys.all, 'quote', institutionId, start, end] as const,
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
 * so all three are read again.
 */
function useDueWrite<Input, Output>(write: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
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

/**
 * The most a proof's picture is stored at on its shorter side: every figure on a slip stays readable, and a long
 * scrolling screenshot keeps its width.
 */
export const PROOF_MAX_SHORT_SIDE = 2560;

/** A file chosen as the proof, and the Institution it is uploaded for. */
export interface ChosenProof {
  institutionId: string;
  file: File;
}

async function uploadProof({ institutionId, file }: ChosenProof): Promise<string> {
  const uploaded = await uploadFile(
    { purpose: PAYMENT_PROOF, institutionId },
    await shrinkImage(file, PROOF_MAX_SHORT_SIDE, 'shorter'),
  );
  return uploaded.id;
}

/** PLT-29, with the proof uploaded first when one was chosen. */
export const useMarkDuePaid = (id: string) =>
  useDueWrite(async ({ body, proof }: { body: PayDueBody; proof: ChosenProof | null }) =>
    duesApi.markPaid(id, proof ? { ...body, proofFileId: await uploadProof(proof) } : body),
  );

/** PLT-65: the file becomes the proof of a Paid due, in place of any it has. */
export const useAttachProof = (id: string) =>
  useDueWrite(async (proof: ChosenProof) => duesApi.attachProof(id, await uploadProof(proof)));

export const useRemoveProof = (id: string) => useDueWrite(() => duesApi.removeProof(id));

export const useCancelDue = (id: string) => useDueWrite((body: CancelDueBody) => duesApi.cancel(id, body));

/** PLT-67 for Download, asked each time: the links last five minutes, and every call is recorded. */
export const useProofLinks = (id: string) => useMutation({ mutationFn: () => duesApi.proofLinks(id) });

/**
 * PLT-67 for Preview: asked once when the preview opens, and forgotten when it closes. Its key is not under
 * `dueKeys`, so a due write does not ask again.
 */
export const useProofPreview = (id: string) =>
  useQuery({
    queryKey: ['due-proof-preview', id],
    queryFn: () => duesApi.proofLinks(id),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
