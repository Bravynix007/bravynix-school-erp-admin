'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadPhoto } from '@/lib/files/upload-picture';
import { CLASSES_KEY } from '../classes/use-classes';
import type { NewStudent, StudentChange } from './student-values';
import { studentsApi, type StudentListQuery } from './students-api';
import type { Student } from './types';

const STUDENTS_KEY = ['school', 'students'] as const;
const oneKey = (id: string) => [...STUDENTS_KEY, 'one', id] as const;
/** The purpose of a student's photo (API design 15.2). */
const STUDENT_PHOTO = 3;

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

/** Sends a photo for a student of the Institution, and answers with the file's ID. */
export function useStudentPhoto(institutionId: string) {
  return useMutation({
    mutationFn: (file: File) => uploadPhoto({ purpose: STUDENT_PHOTO, institutionId }, file),
  });
}
