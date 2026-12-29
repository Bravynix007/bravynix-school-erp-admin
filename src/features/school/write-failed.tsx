'use client';

import type { ReactNode } from 'react';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { reveal } from '@/lib/dom/reveal';
import { useWords } from '@/words/words';
import { ownErrorMessage, type ErrorWords } from './errors';

/** A change that was refused, brought into sight: a long form or a short screen could hide it. */
export function WriteFailed({
  error,
  words = {},
  message,
  action,
}: {
  error: unknown;
  words?: ErrorWords;
  /** In place of the code's words, for a sentence that names something of this refusal. */
  message?: string;
  action?: ReactNode;
}) {
  const t = useWords();
  return (
    <div ref={reveal}>
      <ErrorBanner
        message={message ?? ownErrorMessage(t, error, words)}
        code={error instanceof ApiError ? error.code : undefined}
        action={action}
      />
    </div>
  );
}
