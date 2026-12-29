'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { studentsApi, type StudentListQuery } from './students-api';

const STUDENTS_KEY = ['school', 'students'] as const;

/** One page of the list; the page before it stays while the next is read. */
export function useStudentList(query: StudentListQuery) {
  return useQuery({
    queryKey: [...STUDENTS_KEY, 'list', query],
    queryFn: () => studentsApi.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useStudent(id: string) {
  return useQuery({ queryKey: [...STUDENTS_KEY, 'one', id], queryFn: () => studentsApi.get(id) });
}
