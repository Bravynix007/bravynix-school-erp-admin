import { api, type ApiClient } from '@/lib/api/client';
import type { MarksLine, MarksSheet, MyPaper, SheetSummary } from './types';

/** EXM-10 to EXM-13, EXM-15 to EXM-17 and EXM-24. */
export function createMarksApi(client: ApiClient = api) {
  const sheet = (paperId: string) => `exam-papers/${encodeURIComponent(paperId)}/marks-sheet`;
  const move = (sheetId: string, step: string, body: { version: number; reason?: string }) =>
    client.data<MarksSheet>(`marks-sheets/${encodeURIComponent(sheetId)}/${step}`, { method: 'POST', body });
  return {
    /** The papers the signed-in staff member marks or invigilates this year, in the order they are sat. */
    myPapers: (institutionId: string) =>
      client.data<MyPaper[]>('exam-papers', { query: { institutionId, mine: true } }),
    sheet: (paperId: string) => client.data<MarksSheet>(sheet(paperId)),
    /** The lines replace the sheet's. Without `version`, the first save, which makes the Draft. */
    save: (paperId: string, lines: MarksLine[], version: number | undefined) =>
      client.data<MarksSheet>(sheet(paperId), { method: 'PUT', body: { version, lines } }),
    submit: (sheetId: string, version: number) => move(sheetId, 'submit', { version }),
    /** The sheets of the current year in one status, the longest-waiting first. */
    sheets: (institutionId: string, status: number) =>
      client.data<SheetSummary[]>('marks-sheets', { query: { institutionId, status } }),
    lock: (sheetId: string, version: number) => move(sheetId, 'lock', { version }),
    cancel: (sheetId: string, version: number, reason: string) =>
      move(sheetId, 'cancel', { version, reason }),
    unlock: (sheetId: string, version: number, reason: string) =>
      move(sheetId, 'unlock', { version, reason }),
  };
}

export const marksApi = createMarksApi();
