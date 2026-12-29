'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { uploadDocument, uploadPhoto } from '@/lib/files/upload-picture';
import { yearsKey } from '../academic-years/use-academic-years';
import { classesKey, CLASSES_KEY } from '../classes/use-classes';
import { schoolInstitutionsApi } from '../institutions/institutions-api';
import { INSTITUTIONS_KEY } from '../institutions/use-institutions';
import { SUBJECTS_KEY } from '../subjects/use-subjects';
import { staffApi, type StaffListQuery } from './staff-api';
import type { NewStaff, StaffChange } from './staff-values';
import type { NewTeaching, StaffMember } from './types';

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

/** The purpose of a staff member's document (API design 15.2). */
const STAFF_DOCUMENT = 6;

/** STF-14. */
export function useStaffDocuments(id: string) {
  return useQuery({ queryKey: [...STAFF_KEY, 'documents', id], queryFn: () => staffApi.documents(id) });
}

/** Sends the file of a document to be added, and answers with its ID. */
export function useDocumentUpload(member: StaffMember) {
  return useMutation({
    mutationFn: (file: File) =>
      uploadDocument({ purpose: STAFF_DOCUMENT, institutionId: member.homeInstitutionId }, file),
  });
}

/** STF-15. */
export function useAttachDocument(id: string) {
  return useStaffWrite((body: { title: string; fileId: string }) => staffApi.attachDocument(id, body));
}

/** DOC-03. */
export function useRemoveDocument() {
  return useStaffWrite((documentId: string) => staffApi.removeDocument(documentId));
}

/**
 * A list of the member's saved on its own: the answer is the record as it now is, shown at once. A refusal can mean
 * that something ticked is no longer offered, so what it was ticked from (`offered`) is read again.
 */
function useSavedChoices(id: string, offered: QueryKey, write: (ids: string[]) => Promise<StaffMember>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: (member) => queryClient.setQueryData(oneKey(id), member),
    onError: () => void queryClient.invalidateQueries({ queryKey: offered, exact: true }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** STF-08. */
export function useSetStaffSubjects(id: string) {
  return useSavedChoices(id, SUBJECTS_KEY, (subjectIds) => staffApi.setSubjects(id, subjectIds));
}

/** STF-10. */
export function useSetStaffInstitutions(id: string) {
  return useSavedChoices(id, INSTITUTIONS_KEY, (institutionIds) =>
    staffApi.setInstitutions(id, institutionIds),
  );
}

/**
 * A section or a subject that is refused may have been taken out of use: the years, classes, sections and subjects
 * are chosen from are read again.
 */
function useReadChoicesAgain(institutionId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: yearsKey(institutionId) });
    void queryClient.invalidateQueries({ queryKey: classesKey(institutionId) });
    void queryClient.invalidateQueries({ queryKey: SUBJECTS_KEY, exact: true });
  };
}

/** STF-09, for one year: the record shown takes the answer at once. */
export function useSetClassTeacher(member: StaffMember) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { academicYearId: string; sectionId: string | null }) =>
      staffApi.setClassTeacher(member.id, body),
    onSuccess: (led, { academicYearId }) =>
      queryClient.setQueryData<StaffMember>(oneKey(member.id), (read) => {
        if (!read) return read;
        const others = read.classTeachers.filter((one) => one.academicYearId !== academicYearId);
        return { ...read, classTeachers: led ? [...others, led] : others };
      }),
    onError: useReadChoicesAgain(member.homeInstitutionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** ASG-01: what a member teaches in a year of their home Institution. */
export function useTeaching(member: StaffMember, academicYearId: string) {
  return useQuery({
    queryKey: [...STAFF_KEY, 'teaching', member.id, academicYearId],
    queryFn: () =>
      staffApi.teaching({
        institutionId: member.homeInstitutionId,
        academicYearId,
        staffMemberId: member.id,
      }),
  });
}

/** ASG-02. */
export function useAssignTeaching(member: StaffMember) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewTeaching) => staffApi.assignTeaching(body),
    onError: useReadChoicesAgain(member.homeInstitutionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STAFF_KEY }),
  });
}

/** ASG-03. */
export function useEndTeaching() {
  return useStaffWrite((assignmentId: string) => staffApi.endTeaching(assignmentId));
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

/** INS-08 has no way to ask for one person, so its pages are read until they are found or there are no more. */
async function isAdminOf(institutionId: string, staffMemberId: string): Promise<boolean> {
  for (let page = 1; ; page += 1) {
    const { items, meta } = await schoolInstitutionsApi.admins(institutionId, page);
    if (items.some((one) => one.staffMemberId === staffMemberId)) return true;
    if (page >= meta.totalPages) return false;
  }
}

/** The ones of these Institutions the member is an Admin of. `institutionIds` is `undefined` until they are known. */
export function useAdminAccess(staffMemberId: string, institutionIds: string[] | undefined) {
  return useQuery({
    queryKey: [...STAFF_KEY, 'admin', staffMemberId, institutionIds],
    queryFn: async () => {
      const held = await Promise.all(institutionIds!.map((id) => isAdminOf(id, staffMemberId)));
      return institutionIds!.filter((_, index) => held[index]);
    },
    enabled: institutionIds !== undefined,
  });
}

/** INS-09 for `grant`, INS-10 otherwise. */
export function useSetAdminAccess(staffMemberId: string) {
  return useStaffWrite(async ({ institutionId, grant }: { institutionId: string; grant: boolean }) => {
    if (grant) await schoolInstitutionsApi.grantAdmin(institutionId, staffMemberId);
    else await schoolInstitutionsApi.revokeAdmin(institutionId, staffMemberId);
  });
}
