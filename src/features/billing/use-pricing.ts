'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pricingApi } from './pricing-api';
import type { SetRateBody } from './types';

export const pricingKeys = {
  all: ['pricing'] as const,
  history: (institutionId: string) => [...pricingKeys.all, 'history', institutionId] as const,
};

export function useRateHistory(institutionId: string) {
  return useQuery({
    queryKey: pricingKeys.history(institutionId),
    queryFn: () => pricingApi.history(institutionId),
  });
}

/**
 * A write to the rates reads the history again, and any due quote built from it (C2), which is keyed under the same
 * root. A refused write too: the refusal means the list on screen is out of date.
 */
function useRateWrite<V, T>(mutationFn: (variables: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => client.invalidateQueries({ queryKey: pricingKeys.all }),
  });
}

export function useSetRate(institutionId: string) {
  return useRateWrite((body: SetRateBody) => pricingApi.set(institutionId, body));
}

export function useEditRate(institutionId: string) {
  return useRateWrite(({ rateId, body }: { rateId: string; body: SetRateBody }) =>
    pricingApi.replace(institutionId, rateId, body),
  );
}

export function useDeleteRate(institutionId: string) {
  return useRateWrite((rateId: string) => pricingApi.remove(institutionId, rateId));
}
