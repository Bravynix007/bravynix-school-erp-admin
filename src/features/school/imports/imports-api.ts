import { api, type ApiClient } from '@/lib/api/client';
import type { ImportRun, StartImport } from './types';

/** IMP-01 to IMP-03 and IMP-05. */
export function createImportsApi(client: ApiClient = api) {
  return {
    /** The sample file of a kind, as the server writes it. */
    sample: (template: string) => client.file(`imports/templates/${template}`),
    start: (body: StartImport, idempotencyKey: string) =>
      client.data<{ importId: string }>('imports', { method: 'POST', body, idempotencyKey }),
    get: (id: string) => client.data<ImportRun>(`imports/${encodeURIComponent(id)}`),
  };
}

export const importsApi = createImportsApi();
