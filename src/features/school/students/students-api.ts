import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { Student, StudentFilter, StudentSummary } from './types';

export interface StudentListQuery extends StudentFilter {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** STU-01 and STU-03. */
export function createStudentsApi(client: ApiClient = api) {
  return {
    list: ({ q, academicYearId, classId, sectionId, ...page }: StudentListQuery) =>
      getPage<StudentSummary>(
        'students',
        {
          ...page,
          q: q.trim().length >= 2 ? q.trim() : undefined,
          academicYearId: academicYearId || undefined,
          classId: classId || undefined,
          sectionId: sectionId || undefined,
        },
        client,
      ),
    get: (id: string) => client.data<Student>(`students/${encodeURIComponent(id)}`),
  };
}

export const studentsApi = createStudentsApi();
