import { api, type ApiClient } from '@/lib/api/client';
import type { MarksLine, MarksSheet, MyPaper } from './types';

/** EXM-10 to EXM-13. */
export function createMarksApi(client: ApiClient = api) {
  const sheet = (paperId: string) => `exam-papers/${encodeURIComponent(paperId)}/marks-sheet`;
  return {
    /** The papers the signed-in staff member marks or invigilates this year, in the order they are sat. */
    myPapers: (institutionId: string) =>
      client.data<MyPaper[]>('exam-papers', { query: { institutionId, mine: true } }),
    sheet: (paperId: string) => client.data<MarksSheet>(sheet(paperId)),
    /** The lines replace the sheet's. Without `version`, the first save, which makes the Draft. */
    save: (paperId: string, lines: MarksLine[], version: number | undefined) =>
      client.data<MarksSheet>(sheet(paperId), { method: 'PUT', body: { version, lines } }),
    submit: (sheetId: string, version: number) =>
      client.data<MarksSheet>(`marks-sheets/${encodeURIComponent(sheetId)}/submit`, {
        method: 'POST',
        body: { version },
      }),
  };
}

export const marksApi = createMarksApi();
