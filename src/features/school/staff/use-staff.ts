'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadPhoto } from '@/lib/files/upload-picture';
import { CLASSES_KEY } from '../classes/use-classes';
import { staffApi, type StaffListQuery } from './staff-api';
import type { StaffMember } from './types';

export const STAFF_KEY = ['school', 'staff'] as const;
/** The purpose of a staff member's photo (API design 15.2). */
const STAFF_PHOTO = 4;

/** One page of the list; the page before it stays while the next is read. */
export function useStaffList(query: StaffListQuery) {
  return useQuery({
    queryKey: [...STAFF_KEY, 'list', query],
    queryFn: () => staffApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useStaffMember(id: string) {
  return useQuery({ queryKey: [...STAFF_KEY, 'one', id], queryFn: () => staffApi.get(id) });
}

/**
 * A change to one staff member. Everything is read again however it ends, since a refusal means what is shown is out
 * of date and a lost answer may have been a change made.
 */
function useStaffWrite<V>(write: (input: V) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** STF-06 for `true`, STF-07 for `false`. */
export function useStaffAccess(id: string) {
  return useStaffWrite((block: boolean) => staffApi.block(id, block));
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
