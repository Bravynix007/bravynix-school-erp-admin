import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMasterEntries } from './use-masters';

const list = vi.hoisted(() => vi.fn());
vi.mock('./masters-api', () => ({ schoolMastersApi: { list } }));

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe('useMasterEntries', () => {
  it('asks for a list again only after five minutes', async () => {
    list.mockResolvedValue([]);
    const queryClient = new QueryClient();
    const read = () =>
      renderHook(() => useMasterEntries({ type: 'countries' }), {
        wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
      });
    const first = read();
    await waitFor(() => expect(first.result.current.data).toEqual([]));
    first.unmount();

    vi.setSystemTime(Date.now() + 4 * 60_000);
    read().unmount();
    expect(list).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 2 * 60_000);
    read();
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });
});
