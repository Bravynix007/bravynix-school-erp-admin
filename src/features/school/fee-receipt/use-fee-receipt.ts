'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { keepAnswer } from '@/lib/api/keep-answer';
import { feeReceiptApi } from './fee-receipt-api';
import type { ReceiptChoice, ReceiptSettings } from './types';

const settingsKey = (institutionId: string) => ['school', 'fee-receipt', institutionId] as const;

/** Asked afresh on every visit, so that the form starts from what is stored. */
export function useReceiptSettings(institutionId: string) {
  return useQuery({
    queryKey: settingsKey(institutionId),
    queryFn: () => feeReceiptApi.get(institutionId),
    refetchOnMount: 'always',
  });
}

/** Whether this save, or the one before it, may have been stored although it did not answer with that. */
const mayBeStored = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === 0 || error.status >= 500 || error.code === 'VERSION_CONFLICT');

/** Whether what is stored is what was sent. */
const holds = (stored: ReceiptSettings, sent: ReceiptChoice) =>
  (Object.keys(sent) as (keyof ReceiptChoice)[]).every((key) => stored[key] === sent[key]);

/**
 * FEE-17. When the answer to a save is lost the server may have saved all the same, and would then refuse the next
 * one as somebody else's change. What is stored is read, and if it is what was sent, it is saved.
 */
async function save(institutionId: string, choice: ReceiptChoice, version: number) {
  try {
    return await feeReceiptApi.save(institutionId, choice, version);
  } catch (error) {
    if (!mayBeStored(error)) throw error;
    const stored = await feeReceiptApi.get(institutionId).catch(() => null);
    if (stored && stored.version !== version && holds(stored, choice)) return stored;
    throw error;
  }
}

/** The answer is what is now stored. */
export function useSaveReceiptSettings(institutionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ choice, version }: { choice: ReceiptChoice; version: number }) =>
      save(institutionId, choice, version),
    onSuccess: (saved) => keepAnswer(queryClient, settingsKey(institutionId), saved),
  });
}

/** FEE-18. */
export function usePreviewReceipt(institutionId: string) {
  return useMutation({
    mutationFn: (choice: ReceiptChoice) => feeReceiptApi.preview(institutionId, choice),
  });
}
