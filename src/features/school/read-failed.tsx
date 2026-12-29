'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { useWords } from '@/words/words';
import { ownErrorMessage, schoolErrorMessage, type ErrorWords } from './errors';

/** A read of a school page that failed, with Try again. */
export function ReadFailed({
  error,
  notFound,
  words,
  onRetry,
}: {
  error: unknown;
  notFound?: string;
  /** The page's own words for the codes it knows better. */
  words?: ErrorWords;
  onRetry: () => void;
}) {
  const t = useWords();
  return (
    <ErrorBanner
      message={words ? ownErrorMessage(t, error, words) : schoolErrorMessage(t, error, notFound)}
      code={error instanceof ApiError ? error.code : undefined}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('retry')}
        </Button>
      }
    />
  );
}

/**
 * Try again for a page that reads more than one list: every one that failed is read again. With only one read, the
 * next one's message would be left where the first was.
 */
export const retryFailed = (reads: Pick<UseQueryResult, 'isError' | 'refetch'>[]) =>
  Promise.all(reads.filter((read) => read.isError).map((read) => read.refetch()));
