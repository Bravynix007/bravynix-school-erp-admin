import { api, type ApiClient } from '@/lib/api/client';
import type { Institution, InstitutionChange, InstitutionSummary, NewInstitution } from './types';

/** INS-01 to INS-05 and INS-11: the Institutions an Owner or an Admin works in. The API keeps each to their own. */
export function createSchoolInstitutionsApi(client: ApiClient = api) {
  const one = (id: string) => `institutions/${encodeURIComponent(id)}`;
  return {
    list: () => client.data<InstitutionSummary[]>('institutions'),
    get: (id: string) => client.data<Institution>(one(id)),
    create: (body: NewInstitution) => client.data<Institution>('institutions', { method: 'POST', body }),
    update: (id: string, body: InstitutionChange) =>
      client.data<Institution>(one(id), { method: 'PATCH', body }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
    /** An uploaded file becomes the logo; `null` takes it off. */
    setLogo: (id: string, logoFileId: string | null) =>
      client.data<Institution>(`${one(id)}/logo`, { method: 'PUT', body: { logoFileId } }),
  };
}

export const schoolInstitutionsApi = createSchoolInstitutionsApi();
