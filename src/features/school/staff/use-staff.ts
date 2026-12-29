'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadPhoto } from '@/lib/files/upload-picture';
import { CLASSES_KEY } from '../classes/use-classes';
import { staffApi, type StaffListQuery } from './staff-api';
import type { NewStaff, StaffChange } from './staff-values';
import type { StaffMember } from './types';

export const STAFF_KEY = ['school', 'staff'] as const;
/** The purpose of a staff member's photo (API design 15.2). */
export const STAFF_PHOTO = 4;

/** One page of the list; the page before it stays while the next is read. */
export function useStaffList(query: StaffListQuery) {
  return useQuery({
    queryKey: [...STAFF_KEY, 'list', query],
    queryFn: () => staffApi.list(query),
    placeholderData: keepPreviousData,
  });
}

const oneKey = (id: string) => [...STAFF_KEY, 'one', id] as const;

/** `readAgain` asks the server on every visit, for a form that must start from what is stored. */
export function useStaffMember(id: string, { readAgain = false } = {}) {
  return useQuery({
    queryKey: oneKey(id),
    queryFn: () => staffApi.get(id),
    refetchOnMount: readAgain ? 'always' : true,
  });
}

/**
 * A change to one staff member. Everything is read again however it ends, since a refusal means what is shown is out
 * of date and a lost answer may have been a change made.
 */
function useStaffWrite<V, R>(write: (input: V) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** STF-02. Everything is read again however it ends: the server may have made it and the answer been lost. */
export function useAddStaff() {
  return useStaffWrite((body: NewStaff) => staffApi.create(body));
}

/** STF-04: the saved record is shown at once, and the list is read again. */
export function useChangeStaff(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StaffChange) => staffApi.update(id, body),
    onSuccess: (member) => queryClient.setQueryData(oneKey(id), member),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** STF-06 for `true`, STF-07 for `false`. */
export function useStaffAccess(id: string) {
  return useStaffWrite((block: boolean) => staffApi.block(id, block));
}

/** STF-11: the Aadhaar number, set or cleared with `null`. */
export function useStaffAadhaar(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (number: string | null) => {
      await staffApi.setAadhaar(id, number);
      // One that another record holds is refused (409), never set with a note.
      return { elsewhere: false };
    },
    // The number typed is let go of with the screen that asked.
    gcTime: 0,
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** STF-12. */
export function useRevealStaffAadhaar(id: string) {
  return useMutation({ mutationFn: (reason: string) => staffApi.revealAadhaar(id, reason), gcTime: 0 });
}

/** STF-16: a file is sent and set, and `null` takes the photo off. */
export function useSetStaffPhoto(member: StaffMember) {
  return useStaffWrite(async (file: File | null) => {
    const upload = { purpose: STAFF_PHOTO, institutionId: member.homeInstitutionId };
    return staffApi.setPhoto(member.id, file ? await uploadPhoto(upload, file) : null);
  });
}

/** STF-05. Their sections lose their class teacher, so the classes are read again too. */
export function useDeactivateStaff(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => staffApi.deactivate(id),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
        queryClient.invalidateQueries({ queryKey: CLASSES_KEY }),
      ]),
  });
}
