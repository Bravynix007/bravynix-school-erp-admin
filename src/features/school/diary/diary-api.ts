import { api, type ApiClient } from '@/lib/api/client';
import type { DiaryEntry, DiaryFields, DiarySubject } from './types';

/** DIA-01 to DIA-05 (API design 10.14a). */
export function createDiaryApi(client: ApiClient = api) {
  const entry = (id: string) => `diary-entries/${encodeURIComponent(id)}`;
  return {
    list: (sectionId: string, date: string) =>
      client.data<DiaryEntry[]>('diary-entries', { query: { sectionId, date } }),
    subjects: (sectionId: string) => client.data<DiarySubject[]>('diary-subjects', { query: { sectionId } }),
    add: (sectionId: string, fields: DiaryFields) =>
      client.data<DiaryEntry>('diary-entries', { method: 'POST', body: { sectionId, ...fields } }),
    // The version that was read, and only the fields that differ, so a date that was not touched is not checked again.
    change: (before: DiaryEntry, fields: DiaryFields) =>
      client.data<DiaryEntry>(entry(before.id), {
        method: 'PATCH',
        body: {
          version: before.version,
          ...(fields.subjectId !== before.subject.id && { subjectId: fields.subjectId }),
          ...(fields.diaryDate !== before.diaryDate && { diaryDate: fields.diaryDate }),
          ...(fields.description !== before.description && { description: fields.description }),
        },
      }),
    remove: (id: string) => client.data<unknown>(entry(id), { method: 'DELETE' }),
  };
}

export const diaryApi = createDiaryApi();
