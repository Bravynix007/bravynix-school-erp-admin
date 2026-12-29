import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { NewStudent, StudentChange } from './student-values';
import type { Student, StudentFilter, StudentSummary } from './types';

export interface StudentListQuery extends StudentFilter {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** STU-01 to STU-04. */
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
    /** The student added, and the second looks the server asked for, such as a section over its capacity. */
    async create(body: NewStudent) {
      const envelope = await client.request<Student>('students', { method: 'POST', body });
      const meta = envelope.meta as { warnings?: string[] } | null;
      return { student: envelope.data!, warnings: meta?.warnings ?? [] };
    },
    update: (id: string, body: StudentChange) =>
      client.data<Student>(`students/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  };
}

export const studentsApi = createStudentsApi();
