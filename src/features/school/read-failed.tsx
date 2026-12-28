'use client';

import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { useWords } from '@/words/words';
import { schoolErrorMessage } from './errors';

/** A read of a school page that failed, with Try again. */
export function ReadFailed({
  error,
  notFound,
  onRetry,
}: {
  error: unknown;
  notFound?: string;
  onRetry: () => void;
}) {
  const t = useWords();
  return (
    <ErrorBanner
      message={schoolErrorMessage(t, error, notFound)}
      code={error instanceof ApiError ? error.code : undefined}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('retry')}
        </Button>
      }
    />
  );
}
