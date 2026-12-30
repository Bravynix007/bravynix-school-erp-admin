import { api, type ApiClient } from '@/lib/api/client';
import type { Checklist, ChecklistCard } from './types';

/** The person's own checklists (API design 9.10, CHK-01 to CHK-09). Every write answers the checklist as it now is. */
export function createChecklistsApi(client: ApiClient = api) {
  const one = (id: string) => `checklists/${encodeURIComponent(id)}`;
  const point = (id: string, itemId: string) => `${one(id)}/items/${encodeURIComponent(itemId)}`;
  return {
    /** CHK-01: every checklist with its progress, the one changed last first. Not paged. */
    list: () => client.data<ChecklistCard[]>('checklists'),
    /** CHK-02: with 1 to 100 points. */
    create: (body: { title: string; items: string[] }) =>
      client.data<Checklist>('checklists', { method: 'POST', body }),
    /** CHK-03. */
    get: (id: string) => client.data<Checklist>(one(id)),
    /** CHK-04. */
    rename: (id: string, title: string) =>
      client.data<Checklist>(one(id), { method: 'PATCH', body: { title } }),
    /** CHK-05: deletes it for good. */
    remove: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    /** CHK-06. */
    addPoint: (id: string, text: string) =>
      client.data<Checklist>(`${one(id)}/items`, { method: 'POST', body: { text } }),
    /** CHK-07: ticks or unticks a point. */
    setDone: (id: string, itemId: string, isDone: boolean) =>
      client.data<Checklist>(point(id, itemId), { method: 'PATCH', body: { isDone } }),
    /** CHK-08. */
    removePoint: (id: string, itemId: string) =>
      client.data<Checklist>(point(id, itemId), { method: 'DELETE' }),
    /** CHK-09: ticks every point. */
    markAllDone: (id: string) => client.data<Checklist>(`${one(id)}/mark-all-done`, { method: 'POST' }),
  };
}

export const checklistsApi = createChecklistsApi();
