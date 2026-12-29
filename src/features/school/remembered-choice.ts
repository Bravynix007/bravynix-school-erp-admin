'use client';

import { useState } from 'react';

/** Null where nothing is kept, or where the browser blocks storage. */
function read(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * The Institution or child a person is looking at, remembered for this tab (as the app remembers it on the phone).
 * Only an ID is kept, and one that is not among `options` is ignored, so another person's choice never shows.
 * Where the browser blocks storage the choice lasts until the page is left. `asked` is one the address names, which
 * the page opens on in place of the remembered one, without forgetting it.
 */
export function useRememberedChoice<T>(
  key: string,
  options: readonly T[],
  idOf: (option: T) => string,
  fallback: T | undefined,
  asked: string | null = null,
): [T | undefined, (id: string) => void] {
  const storageKey = `school.${key}`;
  // The IDs to look for, the first that is among the options winning: the one the address names, then the remembered one.
  const [wanted, setWanted] = useState(() => [
    asked,
    typeof window === 'undefined' ? null : read(storageKey),
  ]);
  const selected =
    wanted.map((id) => options.find((option) => idOf(option) === id)).find((found) => found !== undefined) ??
    fallback;
  const choose = (id: string) => {
    try {
      window.sessionStorage.setItem(storageKey, id);
    } catch {
      /* storage blocked: the choice is not remembered */
    }
    setWanted([id]);
  };
  return [selected, choose];
}
