'use client';

import type { ReactNode } from 'react';
import { SkipLink } from '@/components/shell/skip-link';
import { RequiredLabel } from '@/components/ui/required-label';
import { useWords, WordsProvider } from '@/words/words';

/** Every school page is read in the person's language. */
export function SchoolRoot({ children }: { children: ReactNode }) {
  return (
    <WordsProvider>
      <SkipLink />
      <SharedWords>{children}</SharedWords>
    </WordsProvider>
  );
}

/** Gives the shared parts, which the console's pages use in English, their words in the person's language. */
function SharedWords({ children }: { children: ReactNode }) {
  const t = useWords();
  return <RequiredLabel value={t('fieldRequired')}>{children}</RequiredLabel>;
}
