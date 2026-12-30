'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepAnswer } from '@/lib/api/keep-answer';
import { uploadLogo } from '@/lib/files/upload-picture';
import { schoolInstitutionsApi } from './institutions-api';
import type { InstitutionChange, InstitutionSummary, NewInstitution } from './types';

/** Every read of an Institution starts with this, so one change reads them all again. */
export const INSTITUTIONS_KEY = ['school', 'institutions'] as const;

/** FIL-01 purpose 2, an Institution's logo (API design 15.2). */
const INSTITUTION_LOGO = 2;

/** `wanted` false reads nothing, for a screen that may have no use for them. */
export function useInstitutions({ wanted = true } = {}) {
  return useQuery({
    queryKey: INSTITUTIONS_KEY,
    queryFn: () => schoolInstitutionsApi.list(),
    // Not `skipToken`: screens share this key, and the query keeps the last reader's function.
    enabled: wanted,
  });
}

const oneKey = (id: string) => [...INSTITUTIONS_KEY, id] as const;

/** `readAgain` asks the server on every visit, for a form that must start from what is stored. */
export function useInstitution(id: string, { readAgain = false } = {}) {
  return useQuery({
    queryKey: oneKey(id),
    queryFn: () => schoolInstitutionsApi.get(id),
    refetchOnMount: readAgain ? 'always' : true,
  });
}

/**
 * INS-02, or INS-04 when `id` is given. The saved record is shown at once, and the list is read again. After a failure
 * everything is: the server may have made a change whose answer was lost.
 */
export function useSaveInstitution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: { id: string; body: InstitutionChange } | { id?: undefined; body: NewInstitution }) =>
      save.id === undefined
        ? schoolInstitutionsApi.create(save.body)
        : schoolInstitutionsApi.update(save.id, save.body),
    onSuccess: async (saved) => {
      await keepAnswer(queryClient, oneKey(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY, exact: true });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY }),
  });
}

/** INS-05: it leaves the list. After a failure the reads run again, as for a save. */
export function useDeactivateInstitution(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => schoolInstitutionsApi.deactivate(id),
    onSuccess: () => {
      queryClient.setQueryData<InstitutionSummary[]>(INSTITUTIONS_KEY, (list) =>
        list?.filter((institution) => institution.id !== id),
      );
      void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY, exact: true });
      // Asked again only when it is next opened: the page that is closing must not read it now.
      void queryClient.invalidateQueries({ queryKey: oneKey(id), refetchType: 'none' });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY }),
  });
}

/**
 * A picture becomes the Institution's logo, or `null` takes it off. Home and the list show it too. They are read again
 * after a failure as well: the server may have made a change whose answer was lost.
 */
export function useSetInstitutionLogo(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File | null) =>
      schoolInstitutionsApi.setLogo(
        id,
        file === null ? null : await uploadLogo({ purpose: INSTITUTION_LOGO, institutionId: id }, file),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY }),
  });
}
