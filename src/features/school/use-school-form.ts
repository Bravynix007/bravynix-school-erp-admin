'use client';

import { useState, type RefObject } from 'react';
import { useServerErrors } from '@/components/shell/form-dialog';
import { ApiError } from '@/lib/api/api-error';
import { useFocusRefused } from '@/lib/hooks/use-focus-refused';
import { useWords, type WordKey } from '@/words/words';
import type { ErrorWords } from './errors';

/**
 * The refusals of a school form: what the form itself found wrong before sending, else what the server said of the
 * last save. `words` are the codes the app words itself under a field, per field where the sentence depends on it;
 * any other keeps the server's words.
 */
export function useSchoolForm<T extends HTMLElement>(
  saveError: unknown,
  words: ErrorWords | ((field: string) => ErrorWords) = {},
) {
  const t = useWords();
  const [found, setFound] = useState<ApiError | null>(null);
  const error = found ?? saveError;
  const server = useServerErrors(error);
  const body: RefObject<T | null> = useFocusRefused<T>(error);
  return {
    /** Goes on the element that holds the fields, so the first refused one is brought into sight. */
    body,
    error,
    edit: server.edit,
    /** What to say under `field`, until it is edited. */
    errorOf(field: string): string | undefined {
      const refusal = server.of(field);
      const code = error instanceof ApiError ? error.fieldError(field)?.code : undefined;
      const own = typeof words === 'function' ? words(field) : words;
      const word: WordKey | undefined = code ? own[code] : undefined;
      return refusal && word ? t(word as 'errorGeneric') : refusal;
    },
    /** Takes what the form found (`formProblems`), and says whether the save may go ahead. */
    accept(problems: ApiError | null): boolean {
      setFound(problems);
      return problems === null;
    },
  };
}
