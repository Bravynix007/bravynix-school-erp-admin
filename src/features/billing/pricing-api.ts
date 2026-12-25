import { api, type ApiClient } from '@/lib/api/client';
import type { PriceRate, SetRateBody } from './types';

/** The rate calls PLT-22, PLT-23, PLT-59 and PLT-60 (API design 10.22): per student. */
export function createPricingApi(client: ApiClient = api) {
  const path = (institutionId: string) =>
    `platform/institutions/${encodeURIComponent(institutionId)}/price-rates`;
  const ratePath = (institutionId: string, rateId: string) =>
    `${path(institutionId)}/${encodeURIComponent(rateId)}`;
  return {
    /** Newest effective date first; `inForce` marks the rate that applies today. */
    history: (institutionId: string) => client.data<PriceRate[]>(path(institutionId)),
    set: (institutionId: string, body: SetRateBody) =>
      client.data<PriceRate>(path(institutionId), { method: 'POST', body }),
    /** Edits a scheduled rate: the answer is the new row that takes its place. */
    replace: (institutionId: string, rateId: string, body: SetRateBody) =>
      client.data<PriceRate>(`${ratePath(institutionId, rateId)}/replace`, { method: 'POST', body }),
    remove: (institutionId: string, rateId: string) =>
      client.data<{ id: string }>(ratePath(institutionId, rateId), { method: 'DELETE' }),
  };
}

export const pricingApi = createPricingApi();
