'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import english from './generated/en.json';
import type { WordParams } from './generated/params';
import { useLanguage, type WordLanguage } from './language';
import { formatMessage, type Message, type Values } from './message';

export type WordKey = keyof typeof english;

/** `t('resendIn', { time })`: the message in the language of the page, with its values. */
export type Translate = <K extends WordKey>(
  key: K,
  ...values: K extends keyof WordParams ? [WordParams[K]] : []
) => string;

type Dictionary = Record<WordKey, Message>;

function translator(dictionary: Dictionary, language: WordLanguage): Translate {
  return (key, ...values) => formatMessage(dictionary[key], (values[0] ?? {}) as Values, language);
}

/** For what only a Super Admin sees, and for any page outside {@link WordsProvider}. */
export const inEnglish = translator(english as Dictionary, 'en');

/** Each language but English is fetched when first shown. */
const LOADERS: Record<WordLanguage, () => Promise<Translate>> = {
  en: async () => inEnglish,
  hi: async () => translator((await import('./generated/hi.json')).default as Dictionary, 'hi'),
  kn: async () => translator((await import('./generated/kn.json')).default as Dictionary, 'kn'),
  te: async () => translator((await import('./generated/te.json')).default as Dictionary, 'te'),
};

const WordsContext = createContext<Translate>(inEnglish);

export function useWords(): Translate {
  return useContext(WordsContext);
}

/**
 * The words of the sign-in and school pages, in the language of {@link useLanguage}. The page and the API's messages
 * (`Accept-Language`) follow it. A change keeps the old words on screen until the new ones have arrived.
 */
export function WordsProvider({ children }: { children: ReactNode }) {
  const language = useLanguage();
  const [shown, setShown] = useState<{ language: WordLanguage; t: Translate }>({
    language: 'en',
    t: inEnglish,
  });

  useEffect(() => {
    let active = true;
    LOADERS[language]().then(
      (t) => {
        if (active) setShown({ language, t });
      },
      // The file did not arrive: the words on screen stay.
      () => {},
    );
    return () => {
      active = false;
    };
  }, [language]);

  // Before any passive effect, so the first call a page makes already asks in this language.
  useLayoutEffect(() => {
    document.documentElement.lang = shown.language;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [shown.language]);

  return <WordsContext.Provider value={shown.t}>{children}</WordsContext.Provider>;
}
