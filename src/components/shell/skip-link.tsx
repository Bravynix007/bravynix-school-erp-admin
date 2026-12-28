'use client';

import { useWords } from '@/words/words';

/** The first stop of a keyboard: past the navigation to the page (WCAG 2.4.1). */
export function SkipLink() {
  const t = useWords();
  return (
    <a
      href="#content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
    >
      {t('webSkipToContent')}
    </a>
  );
}
