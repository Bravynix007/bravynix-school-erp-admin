'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepAnswer } from '@/lib/api/keep-answer';
import { rethrowUnlessGone } from '../gone';
import { checklistsApi } from './checklists-api';
import type { Checklist } from './types';

const CHECKLISTS_KEY = ['school', 'checklists'] as const;
const LIST_KEY = [...CHECKLISTS_KEY, 'list'] as const;
const oneKey = (id: string) => [...CHECKLISTS_KEY, 'one', id] as const;

/** CHK-01. */
export function useChecklists() {
  return useQuery({ queryKey: LIST_KEY, queryFn: checklistsApi.list });
}

/** CHK-03. */
export function useChecklist(id: string) {
  return useQuery({ queryKey: oneKey(id), queryFn: () => checklistsApi.get(id) });
}

/** CHK-02. */
export function useAddChecklist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: checklistsApi.create,
    onSettled: () => void queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/**
 * One change to a checklist (CHK-04, CHK-06 to CHK-09): `mutate` takes the call to make. A refused one reads the
 * checklist again, as it may say the page is out of date or the checklist gone.
 */
export function useChangeChecklist(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (change: () => Promise<Checklist>) => change(),
    onSuccess: (changed) => keepAnswer(queryClient, oneKey(id), changed),
    onError: () => void queryClient.invalidateQueries({ queryKey: oneKey(id) }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}

/** CHK-05. */
export function useDeleteChecklist(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => checklistsApi.remove(id).catch(rethrowUnlessGone),
    onSuccess: () => {
      // Asked again only when it is next opened: the page that is closing must not read it now.
      void queryClient.invalidateQueries({ queryKey: oneKey(id), refetchType: 'none' });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });
}
