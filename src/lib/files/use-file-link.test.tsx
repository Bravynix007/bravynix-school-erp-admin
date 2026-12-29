import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/providers';
import { ApiError } from '@/lib/api/api-error';
import { useFileLink } from './use-file-link';

const data = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ api: { data } }));

/** A refusal with the seconds the server asks to be left alone for. */
const refused = (status: number, code: string, retryAfter: number | null = null) =>
  new ApiError(status, code, 'refused', null, [], {}, retryAfter);

/** Reads the link of one file, as the app reads it. */
function read() {
  const queryClient = createQueryClient();
  return renderHook(() => useFileLink('f1'), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

const after = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('useFileLink', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    data.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('asks again after the wait the server names, when a school list asks too much at once', async () => {
    data
      .mockRejectedValueOnce(refused(429, 'RATE_LIMITED', 2))
      .mockResolvedValue({ url: 'https://x.test/a' });
    const link = read();

    await after(1999);
    expect(data).toHaveBeenCalledTimes(1);
    expect(link.result.current).toBeUndefined();

    await after(1);
    expect(data).toHaveBeenCalledTimes(2);
    expect(data).toHaveBeenLastCalledWith('files/f1/download');
    // The screen is told on the next turn.
    await after(1);
    expect(link.result.current).toBe('https://x.test/a');
  });

  it.each([
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
  ])('asks once when the answer is %i', async (status, code) => {
    data.mockRejectedValue(refused(status, code));
    const link = read();

    await after(60_000);
    expect(data).toHaveBeenCalledTimes(1);
    expect(link.result.current).toBeUndefined();
  });
});
