import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Keeps what a write answered as what was read. A read already on its way started before the write, so it is let go:
 * arriving after the answer, it would put the old record back.
 */
export async function keepAnswer<T>(queryClient: QueryClient, queryKey: QueryKey, answer: T): Promise<void> {
  await queryClient.cancelQueries({ queryKey, exact: true });
  queryClient.setQueryData(queryKey, answer);
}
