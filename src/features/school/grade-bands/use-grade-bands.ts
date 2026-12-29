'use client';

import { useQuery } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { gradeBandsApi } from './grade-bands-api';
import type { GradeBand, GradeBandFields } from './types';

const bandsKey = (institutionId: string) => ['school', 'grade-bands', institutionId] as const;

export function useGradeBands(institutionId: string) {
  return useQuery({
    queryKey: bandsKey(institutionId),
    queryFn: () => gradeBandsApi.list(institutionId),
  });
}

/** GRD-02, or GRD-03 when `band` is given. */
export function useSaveGradeBand(institutionId: string) {
  return useListChange(
    bandsKey(institutionId),
    ({ band, fields }: { band?: GradeBand; fields: GradeBandFields }) =>
      band ? gradeBandsApi.update(band, fields) : gradeBandsApi.create(institutionId, fields),
  );
}

export function useDeactivateGradeBand(institutionId: string) {
  return useListChange(bandsKey(institutionId), (band: GradeBand) => gradeBandsApi.deactivate(band.id));
}
