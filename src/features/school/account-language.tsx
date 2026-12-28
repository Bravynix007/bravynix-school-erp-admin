'use client';

import { useEffect, useRef } from 'react';
import { LanguageSelect } from '@/components/ui/language-select';
import { loginErrorMessage } from '@/features/auth/login-errors';
import { useChangeLanguage } from '@/lib/auth/me';
import { accountTakesShown, setLanguage, takeSignIn, useLanguage } from '@/words/language';
import { useWords } from '@/words/words';

/**
 * Keeps the pages in the account's language. Right after sign-in the account may instead take the language picked
 * there (words/language.ts).
 */
export function useAccountLanguage(account: string) {
  const { mutate } = useChangeLanguage();
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current === account) return;
    const signedIn = seen.current === null ? takeSignIn() : null;
    seen.current = account;
    if (signedIn && accountTakesShown(signedIn, account)) {
      setLanguage(signedIn.shown);
      mutate(signedIn.shown);
      return;
    }
    setLanguage(account);
  }, [account, mutate]);
}

/** Saves the choice to the account, then shows it. */
export function AccountLanguageSelect() {
  const t = useWords();
  const language = useLanguage();
  const change = useChangeLanguage();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {change.error ? (
        <p role="alert" className="text-caption text-error">
          {loginErrorMessage(t, change.error)}
        </p>
      ) : null}
      <LanguageSelect
        label={t('languageTitle')}
        value={language}
        disabled={change.isPending}
        onChange={(chosen) => change.mutate(chosen, { onSuccess: () => setLanguage(chosen) })}
      />
    </div>
  );
}
