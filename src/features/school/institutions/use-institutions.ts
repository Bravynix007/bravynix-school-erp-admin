'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadLogo } from '@/lib/files/upload-logo';
import { schoolInstitutionsApi } from './institutions-api';

/** Every read of an Institution starts with this, so one change reads them all again. */
export const INSTITUTIONS_KEY = ['school', 'institutions'] as const;

/** FIL-01 purpose 2, an Institution's logo (API design 15.2). */
const INSTITUTION_LOGO = 2;

export function useInstitutions() {
  return useQuery({ queryKey: INSTITUTIONS_KEY, queryFn: () => schoolInstitutionsApi.list() });
}

export function useInstitution(id: string) {
  return useQuery({
    queryKey: [...INSTITUTIONS_KEY, id],
    queryFn: () => schoolInstitutionsApi.get(id),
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
