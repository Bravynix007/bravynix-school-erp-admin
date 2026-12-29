'use client';

import type { ReactNode } from 'react';
import { AuthFrame } from '@/components/shell/auth-frame';
import { SkipLink } from '@/components/shell/skip-link';
import { LanguageSelect } from '@/components/ui/language-select';
import { pickLanguage, useLanguage } from '@/words/language';
import { useWords, WordsProvider } from '@/words/words';

/** The one sign-in page for everyone (PRD 6.5): the card, with the language to read it in. */
export function SignInPage({ children }: { children: ReactNode }) {
  return (
    <WordsProvider>
      <SkipLink />
      <AuthFrame>
        {children}
        <SignInLanguage />
      </AuthFrame>
    </WordsProvider>
  );
}

function SignInLanguage() {
  const t = useWords();
  const language = useLanguage();
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-5">
      <span aria-hidden="true" className="text-caption text-ink-secondary">
        {t('languageTitle')}
      </span>
      <LanguageSelect label={t('languageTitle')} value={language} onChange={pickLanguage} />
    </div>
  );
}
