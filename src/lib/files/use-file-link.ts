'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';

/** A little under the five minutes a link works for (API design 15.3). */
const LINK_LIFE_MS = 4 * 60_000;

/** FIL-03: a link to a private file, good for five minutes. */
export const fileLink = (fileId: string) =>
  api.data<{ url: string }>(`files/${encodeURIComponent(fileId)}/download`);

/**
 * The address of a private file, such as a person's photo (FIL-03); undefined while it is asked for, when there is no
 * file, and when the caller may not open it. A picture that cannot be had is shown as the person's initials.
 */
export function useFileLink(fileId: string | null): string | undefined {
  return useQuery({
    queryKey: ['file-link', fileId],
    queryFn: fileId === null ? skipToken : () => fileLink(fileId),
    staleTime: LINK_LIFE_MS,
    gcTime: LINK_LIFE_MS,
  }).data?.url;
}
