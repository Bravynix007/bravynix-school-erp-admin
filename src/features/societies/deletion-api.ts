import { api, type ApiClient } from '@/lib/api/client';
import type { DeletionPreview, DeletionState, ScheduleDeletionBody } from './types';

/** Deleting a departed Society, PLT-61 to PLT-64 (API design 10.4m; PRD 9.10). */
export function createDeletionApi(client: ApiClient = api) {
  const of = (societyId: string) => `platform/societies/${encodeURIComponent(societyId)}`;
  return {
    preview: (id: string) => client.data<DeletionPreview>(`${of(id)}/deletion-preview`),
    state: (id: string) => client.data<DeletionState>(`${of(id)}/deletion`),
    schedule: (id: string, body: ScheduleDeletionBody) =>
      client.data<{ id: string; deletionStatus: 1; deletionDueAt: string }>(`${of(id)}/deletion`, {
        method: 'POST',
        body,
      }),
    cancel: (id: string) =>
      client.data<{ id: string; deletionStatus: 0 }>(`${of(id)}/deletion`, { method: 'DELETE' }),
  };
}

export const deletionApi = createDeletionApi();
