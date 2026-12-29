import { api, type ApiClient } from '@/lib/api/client';
import type { Exam, ExamPaper, PaperDetails } from './types';

/** EXM-05 to EXM-09. */
export function createExamPapersApi(client: ApiClient = api) {
  const exam = (id: string) => `exams/${encodeURIComponent(id)}`;
  const one = (id: string) => `exam-papers/${encodeURIComponent(id)}`;
  return {
    /** The active papers in the order they are sat, every section's or, with `sectionId`, one section's. */
    list: (examId: string, sectionId?: string) =>
      client.data<ExamPaper[]>(`${exam(examId)}/papers`, { query: { sectionId } }),
    add: (examId: string, sectionId: string, subjectId: string, details: PaperDetails) =>
      client.data<ExamPaper>(`${exam(examId)}/papers`, {
        method: 'POST',
        body: { sectionId, subjectId, ...details },
      }),
    change: (paper: ExamPaper, details: PaperDetails) =>
      client.data<ExamPaper>(one(paper.id), {
        method: 'PATCH',
        body: { version: paper.version, ...details },
      }),
    remove: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
    publish: (examId: string) => client.data<Exam>(`${exam(examId)}/datesheet/publish`, { method: 'POST' }),
  };
}

export const examPapersApi = createExamPapersApi();
