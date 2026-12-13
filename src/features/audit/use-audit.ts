'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { auditApi } from './audit-api';
import type { AuditQuery } from './types';

export const auditKeys = {
  all: ['audit-log'] as const,
  list: (query: AuditQuery) => [...auditKeys.all, 'list', query] as const,
};

/** The log, a page at a time. The cursor belongs to its filters, so a change of filter starts again. */
export function useAuditLog(query: AuditQuery) {
  return useInfiniteQuery({
    queryKey: auditKeys.list(query),
    queryFn: ({ pageParam }) => auditApi.list(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
