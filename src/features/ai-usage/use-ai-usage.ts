'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { aiUsageApi } from './ai-usage-api';
import type { AiSettingsBody, AiUsageQuery } from './types';

export const aiUsageKeys = {
  all: ['ai-usage'] as const,
  list: (query: AiUsageQuery) => [...aiUsageKeys.all, 'list', query] as const,
};

export function useAiUsage(query: AiUsageQuery) {
  return useQuery({
    queryKey: aiUsageKeys.list(query),
    queryFn: () => aiUsageApi.list(query),
    placeholderData: keepPreviousData,
  });
}

/** A new cap or switch changes the row, so every month and page of the list is read again. */
export function useSetAiSettings(institutionId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AiSettingsBody) => aiUsageApi.setSettings(institutionId, body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: aiUsageKeys.all });
    },
  });
}
