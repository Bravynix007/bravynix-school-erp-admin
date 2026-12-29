'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { schoolMastersApi, type MasterList } from './masters-api';

/** The API lets an answer be used for five minutes. */
const FRESH_FOR_MS = 5 * 60_000;

/** One shared list, or nothing while the parent it hangs on is not chosen (`null`). */
export function useMasterEntries(list: MasterList | null) {
  return useQuery({
    queryKey: ['school', 'masters', list],
    queryFn: list === null ? skipToken : () => schoolMastersApi.list(list),
    staleTime: FRESH_FOR_MS,
  });
}
