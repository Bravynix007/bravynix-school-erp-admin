'use client';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { WriteFailed } from './write-failed';

const STALE: ReadonlySet<string> = new Set(['VERSION_CONFLICT']);

/**
 * What a form says above its buttons of a refused save: nothing when its fields say all of it. No endpoint reads
 * one record of these lists, so a stale one is picked again from the list, which has been read again.
 */
export function SaveRefused({
  error,
  fields,
  words,
  message,
  stale = STALE,
  backLabel,
  onBackToList,
}: {
  error: unknown;
  /** The fields a refusal can name. */
  fields: ReadonlySet<string>;
  words: ErrorWords;
  /** In place of the code's words, for a sentence that names something of this refusal. */
  message?: string;
  /** The codes that say the record is not as it was picked. */
  stale?: ReadonlySet<string>;
  /** In place of "Back to the list", where the way out leads elsewhere. */
  backLabel?: string;
  /** For a record picked from a list, where a stale one is picked again. */
  onBackToList?: () => void;
}) {
  const t = useWords();
  if (!error || onlyFields(error, fields)) return null;
  return (
    <WriteFailed
      error={error}
      words={words}
      message={message}
      action={
        onBackToList && error instanceof ApiError && stale.has(error.code) ? (
          <Button variant="secondary" size="sm" onClick={onBackToList}>
            {backLabel ?? t('backToList')}
          </Button>
        ) : undefined
      }
    />
  );
}
