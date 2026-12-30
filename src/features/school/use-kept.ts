'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** Under it, what was typed on a page and not yet sent. */
const KEPT_KEY = ['school', 'kept'] as const;

/**
 * Holds what was typed on a page while the person is at a page it links to, as the app holds it underneath. `kept` is
 * what was held when the page opened; it is taken once. `name` says which page and record it is of. Signing out clears
 * it with everything else read.
 */
export function useKept<T>(...name: string[]) {
  const queryClient = useQueryClient();
  const key = [...KEPT_KEY, ...name];
  const [kept] = useState(() => queryClient.getQueryData<T>(key));
  const joined = JSON.stringify(key);
  useEffect(() => {
    queryClient.removeQueries({ queryKey: JSON.parse(joined) as string[], exact: true });
  }, [queryClient, joined]);
  const keep = (value: T) => {
    queryClient.setQueryDefaults(KEPT_KEY, { gcTime: Infinity });
    queryClient.setQueryData(key, value);
  };
  return { kept, keep };
}
