'use client';

import { queryOptions, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { pollInterval } from '@/lib/api/operations';
import { openDownload } from '@/lib/files/open-download';
import { exportsApi } from './exports-api';
import type { StartExportBody } from './types';

export const exportKeys = {
  all: ['exports'] as const,
  recent: (institutionId: string) => [...exportKeys.all, 'recent', institutionId] as const,
};

/** The Institution's recent runs, asked again on the API design 16.2 rhythm while one is Queued or Running. */
const recentExports = (institutionId: string) =>
  queryOptions({
    queryKey: exportKeys.recent(institutionId),
    queryFn: () => exportsApi.recent(institutionId),
    refetchInterval: (query) => pollInterval(query.state.data?.items ?? []),
  });

export function useRecentExports(institutionId: string) {
  return useQuery(recentExports(institutionId));
}

/** The recent runs of several Institutions at once, in the order given. */
export function useRecentExportsOf(institutionIds: string[]) {
  return useQueries({ queries: institutionIds.map(recentExports) });
}

/** A start refreshes the list, which then polls the new run. */
export function useStartExport(institutionId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ body, key }: { body: StartExportBody; key: string }) =>
      exportsApi.start(institutionId, body, key),
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: exportKeys.recent(institutionId) });
    },
  });
}

/** Asks for a link to the ZIP and hands it to the browser, which downloads it as an attachment. */
export function useDownloadExport() {
  return useMutation({
    mutationFn: (exportId: string) => exportsApi.downloadLink(exportId),
    onSuccess: (link) => openDownload(link.url),
  });
}
