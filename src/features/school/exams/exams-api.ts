import { api, type ApiClient } from '@/lib/api/client';
import type { Exam, ExamFields } from './types';

/** EXM-01 to EXM-04. */
export function createExamsApi(client: ApiClient = api) {
  const one = (id: string) => `exams/${encodeURIComponent(id)}`;
  return {
    /** The active exams of a year, the earliest start first; without `academicYearId`, of the current year. */
    list: (institutionId: string, academicYearId?: string) =>
      client.data<Exam[]>('exams', { query: { institutionId, academicYearId } }),
    /** Without `academicYearId` the exam joins the current year. */
    create: (institutionId: string, academicYearId: string | undefined, fields: ExamFields) =>
      client.data<Exam>('exams', { method: 'POST', body: { institutionId, academicYearId, ...fields } }),
    update: (exam: Exam, fields: ExamFields) =>
      client.data<Exam>(one(exam.id), { method: 'PATCH', body: { version: exam.version, ...fields } }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const examsApi = createExamsApi();
