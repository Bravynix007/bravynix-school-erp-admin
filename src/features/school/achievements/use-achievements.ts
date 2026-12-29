'use client';

import { useQuery } from '@tanstack/react-query';
import { useListChange } from '../use-list-change';
import { achievementsApi } from './achievements-api';
import type { NewStar } from './types';

const starsKey = (studentId: string) => ['school', 'achievements', studentId] as const;

export function useStars(studentId: string) {
  return useQuery({ queryKey: starsKey(studentId), queryFn: () => achievementsApi.list(studentId) });
}

/** The stars are read again however a change ends, so the counts are always the server's. */
export function useGiveStar(studentId: string) {
  return useListChange(starsKey(studentId), (star: NewStar) => achievementsApi.give(studentId, star));
}

export function useRemoveStar(studentId: string) {
  return useListChange(starsKey(studentId), (id: string) => achievementsApi.remove(id));
}
