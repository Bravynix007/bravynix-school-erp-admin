import { api, type ApiClient } from '@/lib/api/client';
import { getPage, type Page } from '@/lib/api/lists';
import type { NewPerson } from '@/features/users/types';
import type { CreateSocietyBody, Society, SocietyDetail, SocietySummary, UpdateSocietyBody } from './types';

export interface SocietyListQuery {
  page: number;
  limit: number;
  sort: string;
  /** Sent only from 2 characters: the API refuses shorter searches (API design 10.4b). */
  q: string;
  /** `active`, `inactive` or `deleted`; empty for all that are not deleted. */
  status: string;
}

/** The status filter as the API's `status` or `deleted` parameter. */
export function statusQuery(status: string): { status?: number; deleted?: true } {
  if (status === 'active') return { status: 1 };
  if (status === 'inactive') return { status: 0 };
  if (status === 'deleted') return { deleted: true };
  return {};
}

/** The Society calls PLT-02 to PLT-06 and PLT-54 (API design 10.4b), its logo PLT-48 and the Owner seats PLT-09, PLT-10. */
export function createSocietiesApi(client: ApiClient = api) {
  const base = 'platform/societies';
  return {
    list(query: SocietyListQuery): Promise<Page<SocietySummary>> {
      return getPage<SocietySummary>(
        base,
        {
          page: query.page,
          limit: query.limit,
          sort: query.sort,
          q: query.q.trim().length >= 2 ? query.q.trim() : undefined,
          ...statusQuery(query.status),
        },
        client,
      );
    },
    create: (body: CreateSocietyBody) => client.data<SocietyDetail>(base, { method: 'POST', body }),
    get: (id: string) => client.data<SocietyDetail>(`${base}/${encodeURIComponent(id)}`),
    update: (id: string, body: UpdateSocietyBody) =>
      client.data<Society>(`${base}/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
    deactivate: (id: string) =>
      client.data<{ id: string; status: 0 }>(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    reactivate: (id: string) =>
      client.data<{ id: string; status: 1 }>(`${base}/${encodeURIComponent(id)}/reactivate`, {
        method: 'POST',
      }),
    /** PLT-48: sets the Society's logo to an uploaded Ready file, or clears it with `null`. */
    setLogo: (id: string, logoFileId: string | null) =>
      client.data<Society>(`${base}/${encodeURIComponent(id)}/logo`, { method: 'PUT', body: { logoFileId } }),
    /** PLT-09 and PLT-10 (API design 10.4d). */
    addOwner: (id: string, body: NewPerson) =>
      client.data<{ id: string; email: string; displayName: string; societyId: string; seatNo: number }>(
        `${base}/${encodeURIComponent(id)}/owners`,
        { method: 'POST', body },
      ),
    removeOwner: (id: string, userId: string) =>
      client.data<{ id: string; status: 0 }>(
        `${base}/${encodeURIComponent(id)}/owners/${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),
  };
}

export const societiesApi = createSocietiesApi();
