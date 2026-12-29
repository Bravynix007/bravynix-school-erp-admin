'use client';

import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { WriteFailed } from './write-failed';

/**
 * What a form says above its buttons of a refused save: nothing when its fields say all of it. No endpoint reads
 * one record of these lists, so a stale one is picked again from the list, which has been read again.
 */
export function SaveRefused({
  error,
  fields,
  words,
  onBackToList,
}: {
  error: unknown;
  /** The fields a refusal can name. */
  fields: ReadonlySet<string>;
  words: ErrorWords;
  /** For a record picked from a list, where a stale one is picked again. */
  onBackToList?: () => void;
}) {
  const t = useWords();
  if (!error || onlyFields(error, fields)) return null;
  return (
    <WriteFailed
      error={error}
      words={words}
      action={
        onBackToList && error instanceof ApiError && error.code === 'VERSION_CONFLICT' ? (
          <Button variant="secondary" size="sm" onClick={onBackToList}>
            {t('backToList')}
          </Button>
        ) : undefined
      }
    />
  );
}
