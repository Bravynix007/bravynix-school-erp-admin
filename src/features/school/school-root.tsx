'use client';

import type { ReactNode } from 'react';
import { SkipLink } from '@/components/shell/skip-link';
import { WordsProvider } from '@/words/words';

/** Every school page is read in the person's language. */
export function SchoolRoot({ children }: { children: ReactNode }) {
  return (
    <WordsProvider>
      <SkipLink />
      {children}
    </WordsProvider>
  );
}
