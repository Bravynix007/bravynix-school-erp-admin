'use client';

import { useQuery } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { subjectsApi } from './subjects-api';
import type { Subject, SubjectFields } from './types';

export const SUBJECTS_KEY = ['school', 'subjects'] as const;

export function useSubjects() {
  return useQuery({ queryKey: SUBJECTS_KEY, queryFn: () => subjectsApi.list() });
}

/** SUB-02, or SUB-03 when `subject` is given. */
export function useSaveSubject() {
  return useListChange(SUBJECTS_KEY, ({ subject, fields }: { subject?: Subject; fields: SubjectFields }) =>
    subject ? subjectsApi.update(subject, fields) : subjectsApi.create(fields),
  );
}

export function useDeactivateSubject() {
  return useListChange(SUBJECTS_KEY, (subject: Subject) => subjectsApi.deactivate(subject.id));
}
