'use client';

import { useQuery } from '@tanstack/react-query';
import { homeApi } from './home-api';
import type { HomeScope } from './types';

/** The cards of one Institution or child, read again each time the page is opened or returned to. */
export function useHome(scope: HomeScope) {
  return useQuery({
    queryKey: ['school', 'home', scope],
    queryFn: () => homeApi.home(scope),
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}

export function useInstitutions() {
  return useQuery({ queryKey: ['school', 'institutions'], queryFn: () => homeApi.institutions() });
}

export function useSocietyBlocks() {
  return useQuery({ queryKey: ['school', 'society-blocks'], queryFn: () => homeApi.societyBlocks() });
}
