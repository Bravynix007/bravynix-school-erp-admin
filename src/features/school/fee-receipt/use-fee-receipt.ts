'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

/** FEE-17. The answer is what is now stored. */
export function useSaveReceiptSettings(institutionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ choice, version }: { choice: ReceiptChoice; version: number }) =>
      feeReceiptApi.save(institutionId, choice, version),
    onSuccess: (saved) => queryClient.setQueryData<ReceiptSettings>(settingsKey(institutionId), saved),
  });
}

/** FEE-18. */
export function usePreviewReceipt(institutionId: string) {
  return useMutation({
    mutationFn: (choice: ReceiptChoice) => feeReceiptApi.preview(institutionId, choice),
  });
}
