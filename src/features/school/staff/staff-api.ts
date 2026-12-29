import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { NewStaff, StaffChange } from './staff-values';
import type { StaffMember, StaffSummary } from './types';

export interface StaffListQuery {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** STF-01 to STF-07, STF-11, STF-12 and STF-16. */
export function createStaffApi(client: ApiClient = api) {
  const one = (id: string) => `staff/${encodeURIComponent(id)}`;
  return {
    list: ({ q, ...page }: StaffListQuery) =>
      getPage<StaffSummary>('staff', { ...page, q: q.trim().length >= 2 ? q.trim() : undefined }, client),
    get: (id: string) => client.data<StaffMember>(one(id)),
    create: (body: NewStaff) => client.data<StaffMember>('staff', { method: 'POST', body }),
    update: (id: string, body: StaffChange) => client.data<StaffMember>(one(id), { method: 'PATCH', body }),
    deactivate: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    block: (id: string, block: boolean) =>
      client.data<StaffMember>(`${one(id)}/${block ? 'block' : 'unblock'}`, { method: 'POST' }),
    setAadhaar: (id: string, aadhaar: string | null) =>
      client.data<unknown>(`${one(id)}/identity`, { method: 'PUT', body: { aadhaar } }),
    async revealAadhaar(id: string, reason: string) {
      const body = { field: 'aadhaar', reason };
      const path = `${one(id)}/identity/reveal`;
      return (await client.data<{ value: string }>(path, { method: 'POST', body })).value;
    },
    setPhoto: (id: string, photoFileId: string | null) =>
      client.data<StaffMember>(`${one(id)}/photo`, { method: 'PUT', body: { photoFileId } }),
  };
}

export const staffApi = createStaffApi();
