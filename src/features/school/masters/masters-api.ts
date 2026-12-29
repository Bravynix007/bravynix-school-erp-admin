import { api, type ApiClient } from '@/lib/api/client';

/** One shown entry of a list every school picks from (API design 10.4g). */
export interface MasterEntry {
  id: string;
  name: string;
}

/** Which list, and for a list that hangs on another, the parent's ID. */
export type MasterList =
  | { type: 'class-categories' }
  | { type: 'countries' }
  | { type: 'states'; countryId: string }
  | { type: 'cities'; stateId: string };

/** MST-01. The browser keeps each answer as long as the API allows. */
export function createSchoolMastersApi(client: ApiClient = api) {
  return {
    list: ({ type, ...parent }: MasterList) =>
      client.data<MasterEntry[]>(`masters/${type}`, { query: parent }),
  };
}

export const schoolMastersApi = createSchoolMastersApi();
