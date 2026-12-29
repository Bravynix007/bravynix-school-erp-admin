'use client';

import { useCallback, useEffect, useRef } from 'react';
import { ApiError } from './api-error';

/** Codes that say the first request may have landed: the key must be sent again, never replaced. */
const MAY_HAVE_LANDED = new Set([
  'IDEMPOTENCY_IN_PROGRESS',
  'RESOURCE_BUSY',
  'IDEMPOTENCY_KEY_REUSED',
  'UNEXPECTED_RESPONSE',
]);

/** A refusal the API sent: a 4xx with a code of its own, other than one that says the first request may have landed. */
export function isDefiniteRefusal(error: unknown): boolean {
  return (
    error instanceof ApiError && error.status >= 400 && error.status < 500 && !MAY_HAVE_LANDED.has(error.code)
  );
}

/**
 * The Idempotency-Key of one form (API design 14). A refusal (409, 422) is stored with its key for 24 hours, so
 * sending the same key again would replay it: after a definite refusal the next send takes a new key. While the
 * outcome is unknown (no answer, a 5xx, a request still in progress) the first send may have landed, so the key is
 * kept even when the details change: the API replays it, or answers IDEMPOTENCY_KEY_REUSED, instead of doing the
 * work twice. `error` is the last error of the write; the returned function gives the key for the next send.
 *
 * A screen that stays open while its choices change, such as an import, names what it is sending (`attempt`): other
 * choices are another attempt, with a key of its own.
 */
export function useIdempotencyKey(error: unknown): (attempt?: string) => string {
  const sent = useRef<{ key: string; attempt: string; refused: boolean } | null>(null);
  useEffect(() => {
    if (sent.current && error && isDefiniteRefusal(error)) sent.current.refused = true;
  }, [error]);
  return useCallback((attempt = '') => {
    if (sent.current === null || sent.current.refused || sent.current.attempt !== attempt) {
      sent.current = { key: crypto.randomUUID(), attempt, refused: false };
    }
    return sent.current.key;
  }, []);
}
