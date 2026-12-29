import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api-error';
import { useIdempotencyKey } from './idempotency';

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

function start() {
  const hook = renderHook(({ error }) => useIdempotencyKey(error), {
    initialProps: { error: null as unknown },
  });
  return {
    key: (attempt?: string) => hook.result.current(attempt),
    fails: (error: unknown) => hook.rerender({ error }),
  };
}

describe('useIdempotencyKey', () => {
  it('keeps the key while the outcome is unknown, and takes a new one after a refusal', () => {
    const form = start();
    const first = form.key();
    form.fails(ApiError.network(new TypeError('offline')));
    expect(form.key()).toBe(first);
    form.fails(refused(409, 'IDEMPOTENCY_IN_PROGRESS'));
    expect(form.key()).toBe(first);
    form.fails(refused(409, 'DUPLICATE'));
    expect(form.key()).not.toBe(first);
  });

  it('takes a new key for another attempt, and keeps it while that one is repeated', () => {
    const form = start();
    const first = form.key('class 7');
    expect(form.key('class 7')).toBe(first);
    const second = form.key('class 8');
    expect(second).not.toBe(first);
    expect(form.key('class 8')).toBe(second);
  });
});
