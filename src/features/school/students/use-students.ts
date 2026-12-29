'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadPhoto } from '@/lib/files/upload-picture';
import { CLASSES_KEY } from '../classes/use-classes';
import type { GuardianChange, NewGuardian, NewStudent, StudentChange } from './student-values';
import { studentsApi, type StudentListQuery } from './students-api';
import type {
  ClassCorrection,
  ClassPromotion,
  IdentityChange,
  LeavingReason,
  Move,
  Promotion,
  PromotionResult,
  Student,
} from './types';

export const STUDENTS_KEY = ['school', 'students'] as const;
const oneKey = (id: string) => [...STUDENTS_KEY, 'one', id] as const;
/** The purpose of a student's photo (API design 15.2). */
export const STUDENT_PHOTO = 3;

/** One page of the list; the page before it stays while the next is read. */
export function useStudentList(query: StudentListQuery) {
  return useQuery({
    queryKey: [...STUDENTS_KEY, 'list', query],
    queryFn: () => studentsApi.list(query),
    placeholderData: keepPreviousData,
  });
}

/** `readAgain` asks the server on every visit, for a form that must start from what is stored. */
export function useStudent(id: string, { readAgain = false } = {}) {
  return useQuery({
    queryKey: oneKey(id),
    queryFn: () => studentsApi.get(id),
    refetchOnMount: readAgain ? 'always' : true,
  });
}

/** A student of a teacher's own sections. */
export function useClassroomStudent(id: string) {
  return useQuery({
    queryKey: [...STUDENTS_KEY, 'classroom', id],
    queryFn: () => studentsApi.getInClassroom(id),
  });
}

/**
 * STU-02. Everything is read again however it ends, the classes' counts of students among it: the server may have
 * made a change whose answer was lost.
 */
export function useAddStudent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NewStudent) => studentsApi.create(body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: STUDENTS_KEY }),
        queryClient.invalidateQueries({ queryKey: CLASSES_KEY }),
      ]),
  });
}

/** STU-04: the saved record is shown at once, and the list is read again. */
export function useChangeStudent(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StudentChange) => studentsApi.update(id, body),
    onSuccess: (student: Student) => queryClient.setQueryData(oneKey(id), student),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STUDENTS_KEY }),
  });
}

/**
 * A change to one student. Everything is read again however it ends, since a refusal means what is shown is out of
 * date and a lost answer may have been a change made. `placed` for one that changes who sits where, which the
 * classes and sections count.
 */
function useStudentWrite<V, R>(write: (input: V) => Promise<R>, { placed = false } = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    // What an answer holds, a number shown whole among it, is let go of with the screen that asked.
    gcTime: 0,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: STUDENTS_KEY }),
        placed ? queryClient.invalidateQueries({ queryKey: CLASSES_KEY }) : undefined,
      ]),
  });
}

/** STU-04 with the photo alone: a file is sent and set, and `null` takes the photo off. */
export function useSetStudentPhoto(student: Student) {
  return useStudentWrite(async (file: File | null) => {
    const upload = { purpose: STUDENT_PHOTO, institutionId: student.institutionId };
    const photoFileId = file ? await uploadPhoto(upload, file) : null;
    return studentsApi.update(student.id, { version: student.version, photoFileId });
  });
}

/** STU-06 for `true`, STU-07 for `false`. */
export function useStudentAccess(id: string) {
  return useStudentWrite((block: boolean) => studentsApi.block(id, block));
}

/** STU-10: one of the two identity numbers, set or cleared with `null`. */
export function useStudentNumber(id: string, field: 'aadhaarNumber' | 'birthCertificateNumber') {
  return useStudentWrite(async (number: string | null) => {
    const change = { [field]: number } as IdentityChange;
    const { warnings } = await studentsApi.setIdentity(id, change);
    return { elsewhere: warnings.includes('AADHAAR_EXISTS_IN_SOCIETY') };
  });
}

/** STU-11. */
export function useRevealAadhaar(id: string) {
  return useMutation({ mutationFn: (reason: string) => studentsApi.revealAadhaar(id, reason), gcTime: 0 });
}

/** STU-08 and STU-12. */
export function useMoveStudent(id: string) {
  return useStudentWrite(
    (change: { move: Move } | { correction: ClassCorrection }) =>
      'move' in change ? studentsApi.move(id, change.move) : studentsApi.correctClass(id, change.correction),
    { placed: true },
  );
}

/** What a promotion answers with, of one student or of a class. */
export interface Promoted {
  result: PromotionResult;
  warnings: string[];
}

/** STU-09 for a student, PRM-01 for a class or section. */
export function usePromote() {
  return useStudentWrite(
    async (
      input: { id: string; promotion: Promotion } | { group: ClassPromotion; key: string },
    ): Promise<Promoted> => {
      if ('group' in input) {
        const { data, warnings } = await studentsApi.promoteClass(input.group, input.key);
        return { result: data, warnings };
      }
      const { warnings } = await studentsApi.promote(input.id, input.promotion);
      return { result: { promotedCount: 1, skipped: [] }, warnings };
    },
    { placed: true },
  );
}

/** GDN-02. */
export function useAddGuardian(studentId: string) {
  return useStudentWrite((body: NewGuardian) => studentsApi.addGuardian(studentId, body));
}

/** GDN-03. */
export function useChangeGuardian() {
  return useStudentWrite(({ id, body }: { id: string; body: GuardianChange }) =>
    studentsApi.updateGuardian(id, body),
  );
}

/** GDN-04. */
export function useRemoveGuardian() {
  return useStudentWrite((guardianId: string) => studentsApi.removeGuardian(guardianId));
}

/** STU-05. */
export function useDeactivateStudent(id: string) {
  return useStudentWrite((reason: LeavingReason) => studentsApi.deactivate(id, reason), { placed: true });
}
