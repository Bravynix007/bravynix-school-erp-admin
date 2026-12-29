import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { StaffMember, StaffSummary } from './types';

export interface StaffListQuery {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** STF-01, STF-03, STF-05 to STF-07 and STF-16. */
export function createStaffApi(client: ApiClient = api) {
  const one = (id: string) => `staff/${encodeURIComponent(id)}`;
  return {
    list: ({ q, ...page }: StaffListQuery) =>
      getPage<StaffSummary>('staff', { ...page, q: q.trim().length >= 2 ? q.trim() : undefined }, client),
    get: (id: string) => client.data<StaffMember>(one(id)),
    deactivate: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    block: (id: string, block: boolean) =>
      client.data<StaffMember>(`${one(id)}/${block ? 'block' : 'unblock'}`, { method: 'POST' }),
    setPhoto: (id: string, photoFileId: string | null) =>
      client.data<StaffMember>(`${one(id)}/photo`, { method: 'PUT', body: { photoFileId } }),
  };
}

export const staffApi = createStaffApi();
