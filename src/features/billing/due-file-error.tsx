'use client';

import { WriteError } from '@/components/shell/write-error';
import { ApiError } from '@/lib/api/api-error';
import { isStale } from '@/lib/api/error-copy';

/**
 * A failure after which the due may no longer be as the sheet shows it: its state moved on, what was asked for is gone,
 * or the answer was lost on its way back.
 */
const mayHaveChanged = (error: unknown) =>
  isStale(error) || (error instanceof ApiError && ['NOT_FOUND', 'NETWORK_ERROR'].includes(error.code));

/**
 * A refused call on the receipt or the proof of a Paid due. It stays in view with Reload, so that the operator knows why
 * the sheet then changes.
 */
export function DueFileError({
  error,
  errorCopy,
  onReload,
}: {
  error: unknown;
  errorCopy: Record<string, string>;
  onReload: () => void;
}) {
  return <WriteError error={error} overrides={errorCopy} onReload={onReload} reloadWhen={mayHaveChanged} />;
}
