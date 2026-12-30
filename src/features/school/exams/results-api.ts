import { api, type ApiClient } from '@/lib/api/client';
import type { ResultMark, ResultPreview, SectionResult, StudentResults } from './types';

/** EXM-18 to EXM-23. */
export function createResultsApi(client: ApiClient = api) {
  const ofExam = (examId: string, rest: string) => `exams/${encodeURIComponent(examId)}/${rest}`;
  return {
    results: (examId: string, sectionId: string) =>
      client.data<SectionResult>(ofExam(examId, 'results'), { query: { sectionId } }),
    preview: (examId: string, sectionId: string) =>
      client.data<ResultPreview>(ofExam(examId, 'results/preview'), { query: { sectionId } }),
    /** Without `academicYearId`, of the current year. */
    ofStudent: (studentId: string, academicYearId?: string) =>
      client.data<StudentResults>(`students/${encodeURIComponent(studentId)}/results`, {
        query: { academicYearId },
      }),
    publish: (examId: string, sectionId: string) =>
      client.data<unknown>(ofExam(examId, 'publications'), { method: 'POST', body: { sectionId } }),
    withdraw: (publicationId: string, reason: string) =>
      client.data<unknown>(`result-publications/${encodeURIComponent(publicationId)}/withdraw`, {
        method: 'POST',
        body: { reason },
      }),
    /** The marks of the papers named, of one student; the other papers and students are not touched. */
    saveStudentMarks: (examId: string, studentId: string, marks: ResultMark[]) =>
      client.data<unknown>(ofExam(examId, `students/${encodeURIComponent(studentId)}/marks`), {
        method: 'PUT',
        body: { marks },
      }),
  };
}

export const resultsApi = createResultsApi();
