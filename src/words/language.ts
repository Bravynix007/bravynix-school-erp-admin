/**
 * The language of the sign-in and school pages, one the app has all its texts in (PRD 11.3). It starts from the
 * browser's and then follows the person's choice. Super Admin pages are in English and do not read it.
 */
import { useSyncExternalStore } from 'react';
import { WORD_LANGUAGES } from './keys';

export type WordLanguage = (typeof WORD_LANGUAGES)[number];

/** Each language under its own name, so a person who cannot read the one on screen still finds theirs. */
export const LANGUAGE_NAMES: Record<WordLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी',
  kn: 'ಕನ್ನಡ',
  te: 'తెలుగు',
};

const KEY = 'bravynix.language';
const listeners = new Set<() => void>();
/** The language set on this page, which holds where the browser blocks storage. */
let chosen: WordLanguage | null = null;
/** What was picked on the sign-in page since the last sign-in here. */
let picked: WordLanguage | null = null;
let arrival: SignInLanguage | null = null;

/** [code] where the website has its words in it, else null. An account may hold a language it has none for. */
export function supportedLanguage(code: string | null | undefined): WordLanguage | null {
  return WORD_LANGUAGES.find((language) => language === code) ?? null;
}

function remembered(): WordLanguage | null {
  try {
    return supportedLanguage(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function fromBrowser(): WordLanguage {
  for (const tag of navigator.languages) {
    const language = supportedLanguage(tag.split('-')[0]);
    if (language) return language;
  }
  return 'en';
}

export function readLanguage(): WordLanguage {
  return chosen ?? remembered() ?? fromBrowser();
}

/** Shows [code], English where the website has no words in it, and remembers it on this browser. */
export function setLanguage(code: string): void {
  chosen = supportedLanguage(code) ?? 'en';
  try {
    window.localStorage.setItem(KEY, chosen);
  } catch {
    /* storage blocked: the choice lasts until the page reloads */
  }
  for (const listener of listeners) listener();
}

/** A choice made on the sign-in page, before there is an account to save it to. */
export function pickLanguage(code: WordLanguage): void {
  picked = code;
  setLanguage(code);
}

export interface SignInLanguage {
  shown: WordLanguage;
  picked: boolean;
  /** This browser already held a choice, which may be another person's. */
  remembered: boolean;
}

/** Called when a school user signs in, for the school pages to settle the language with their account. */
export function noteSignIn(): void {
  const shown = readLanguage();
  // A pick counts while it is still on screen: another tab may have changed the language since.
  arrival = { shown, picked: picked === shown, remembered: remembered() !== null };
  picked = null;
}

/** Someone signed in on another tab: what was picked or noted here belongs to whoever used this one before. */
export function forgetSignIn(): void {
  picked = null;
  arrival = null;
}

export function takeSignIn(): SignInLanguage | null {
  const noted = arrival;
  arrival = null;
  return noted;
}

/**
 * The phone app's rule: the account takes the language on screen when the person picked it on the sign-in page. Failing
 * that, only an account holding English, which nobody has chosen for, takes it, and only from a browser that remembers
 * no choice and so shows its own.
 */
export function accountTakesShown(noted: SignInLanguage, account: string): boolean {
  return noted.shown !== account && (noted.picked || (account === 'en' && !noted.remembered));
}

function subscribe(onChange: () => void): () => void {
  // Another tab changed it.
  const changedElsewhere = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    chosen = null;
    onChange();
  };
  listeners.add(onChange);
  window.addEventListener('storage', changedElsewhere);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', changedElsewhere);
  };
}

export function useLanguage(): WordLanguage {
  return useSyncExternalStore(subscribe, readLanguage, () => 'en');
}
