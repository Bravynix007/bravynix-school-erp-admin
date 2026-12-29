'use client';

import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

/** A change to a list's records. The list is read again whether it was made or refused, which finds it out of date. */
export function useListChange<T>(queryKey: QueryKey, change: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
