'use client';

import { useState } from 'react';

/**
 * The Institution or child a person is looking at, remembered for this tab (as the app remembers it on the phone).
 * Only an ID is kept, and one that is not among `options` is ignored, so another person's choice never shows.
 */
export function useRememberedChoice<T>(
  key: string,
  options: readonly T[],
  idOf: (option: T) => string,
  fallback: T | undefined,
): [T | undefined, (id: string) => void] {
  const storageKey = `school.${key}`;
  const [chosen, setChosen] = useState(() =>
    typeof window === 'undefined' ? null : window.sessionStorage.getItem(storageKey),
  );
  const selected = options.find((option) => idOf(option) === chosen) ?? fallback;
  const choose = (id: string) => {
    window.sessionStorage.setItem(storageKey, id);
    setChosen(id);
  };
  return [selected, choose];
}
