import { api, type ApiClient } from '@/lib/api/client';
import type { Subject, SubjectFields } from './types';

/** SUB-01 to SUB-04. The list is the Society's, shared by its Institutions. */
export function createSubjectsApi(client: ApiClient = api) {
  const one = (id: string) => `subjects/${encodeURIComponent(id)}`;
  return {
    /** The active subjects by name. */
    list: () => client.data<Subject[]>('subjects'),
    create: ({ name, code }: SubjectFields) =>
      client.data<Subject>('subjects', {
        method: 'POST',
        // A subject without a code sends none.
        body: { name: name.trim(), code: code.trim() || undefined },
      }),
    update: (subject: Subject, { name, code }: SubjectFields) =>
      client.data<Subject>(one(subject.id), {
        method: 'PATCH',
        // `null` clears the code.
        body: { version: subject.version, name: name.trim(), code: code.trim() || null },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const subjectsApi = createSubjectsApi();
