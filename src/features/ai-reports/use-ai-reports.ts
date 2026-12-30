'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepAnswer } from '@/features/school/keep-answer';
import { aiReportsApi } from './ai-reports-api';
import type { AiReportQuery, ChangeStatusBody } from './types';

export const aiReportKeys = {
  all: ['ai-reports'] as const,
  list: (query: AiReportQuery) => [...aiReportKeys.all, 'list', query] as const,
  detail: (id: string) => [...aiReportKeys.all, 'detail', id] as const,
};

/** The queue, a page at a time. The cursor belongs to its filters, so a change of filter starts again. */
export function useAiReportList(query: AiReportQuery) {
  return useInfiniteQuery({
    queryKey: aiReportKeys.list(query),
    queryFn: ({ pageParam }) => aiReportsApi.list(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useAiReport(id: string | null) {
  return useQuery({
    queryKey: aiReportKeys.detail(id ?? ''),
    queryFn: () => aiReportsApi.get(id ?? ''),
    enabled: id !== null,
  });
}

/** A status change moves the report in the queue and changes what the dashboard counts as open (PLT-01). */
export function useChangeAiReportStatus(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangeStatusBody) => aiReportsApi.changeStatus(id, body),
    onSuccess: async (detail) => {
      await keepAnswer(client, aiReportKeys.detail(id), detail);
      await Promise.all([
        client.invalidateQueries({ queryKey: [...aiReportKeys.all, 'list'] }),
        client.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}
