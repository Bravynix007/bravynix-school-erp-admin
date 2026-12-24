'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shrinkImage } from '@/lib/files/shrink-image';
import { uploadFile } from '@/lib/files/upload-file';
import { societiesApi, type SocietyListQuery } from './societies-api';
import type { NewPerson } from '@/features/users/types';
import type { CreateSocietyBody, UpdateSocietyBody } from './types';

export const societyKeys = {
  all: ['societies'] as const,
  list: (query: SocietyListQuery) => [...societyKeys.all, 'list', query] as const,
  detail: (id: string) => [...societyKeys.all, 'detail', id] as const,
};

export function useSocietyList(query: SocietyListQuery) {
  return useQuery({
    queryKey: societyKeys.list(query),
    queryFn: () => societiesApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useSociety(id: string | null) {
  return useQuery({
    queryKey: societyKeys.detail(id ?? ''),
    queryFn: () => societiesApi.get(id ?? ''),
    enabled: id !== null,
  });
}

/** Every Society write refreshes the lists and the open detail. */
function useSocietyWrite<Input, Output>(write: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: societyKeys.all });
    },
  });
}

export const useCreateSociety = () => useSocietyWrite((body: CreateSocietyBody) => societiesApi.create(body));

export const useUpdateSociety = (id: string) =>
  useSocietyWrite((body: UpdateSocietyBody) => societiesApi.update(id, body));

export const useDeactivateSociety = (id: string) => useSocietyWrite(() => societiesApi.deactivate(id));

export const useReactivateSociety = (id: string) => useSocietyWrite(() => societiesApi.reactivate(id));

/** The longest side a logo is stored at: sharp in every place it is shown, and small in the store. */
export const LOGO_MAX_SIDE = 512;

/** FIL-01 purpose 1, a Society's logo (API design 15.2). */
const SOCIETY_LOGO = 1;

/**
 * PLT-48: a picture becomes the Society's logo (shrunk, uploaded, then set), or `null` clears it. The logo it replaces
 * is released by the server's file sweep.
 */
export const useSetSocietyLogo = (id: string) =>
  useSocietyWrite(async (file: File | null) => {
    if (file === null) return societiesApi.setLogo(id, null);
    const uploaded = await uploadFile(
      { purpose: SOCIETY_LOGO, societyId: id },
      await shrinkImage(file, LOGO_MAX_SIDE),
    );
    return societiesApi.setLogo(id, uploaded.id);
  });

/** An Owner seat changes the Society's Owners and the Users list. */
function useOwnerWrite<Input, Output>(write: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: societyKeys.all }),
        client.invalidateQueries({ queryKey: ['users'] }),
      ]);
    },
  });
}

export const useAddOwner = (societyId: string) =>
  useOwnerWrite((body: NewPerson) => societiesApi.addOwner(societyId, body));

export const useRemoveOwner = (societyId: string) =>
  useOwnerWrite((userId: string) => societiesApi.removeOwner(societyId, userId));
