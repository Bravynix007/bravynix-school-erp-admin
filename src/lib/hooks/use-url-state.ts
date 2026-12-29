'use client';

import { useSearchParams } from 'next/navigation';
import { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react';

/** What is told when a page writes into the address, for those that read what it says now. */
const followers = new Set<() => void>();

function follow(changed: () => void): () => void {
  followers.add(changed);
  return () => followers.delete(changed);
}

/** Every write keeps the history state, which is how Next knows its own entries. */
function replaceAddress(query: string): void {
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
  );
  followers.forEach((changed) => changed());
}

/**
 * Mirrors state into the address bar, so a refresh or a shared link opens the same tab, page or search
 * (DESIGN.md 13). A value that is empty is left out of the URL. It replaces the history entry, so Back
 * still leaves the screen; the console is a static export, so the query is all the server never sees.
 */
export function writeQuery(patch: Record<string, string | null>): void {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === '') params.delete(key);
    else params.set(key, value);
  }
  replaceAddress(params.toString());
}

/** Takes every parameter out of the address, such as when what they narrowed is no longer on screen. */
export function clearQuery(): void {
  replaceAddress('');
}

/**
 * The query as the address holds it now, without the `?`: what a page wrote included, which Next's search params do
 * not follow. For a link that carries the list to another page and back.
 */
export function useWrittenQuery(): string {
  return useSyncExternalStore(
    follow,
    () => window.location.search.slice(1),
    () => '',
  );
}

/**
 * True over what started after `clearQuery`. Next is not told of a write that keeps its history state, as these do,
 * so its search params still say what the address said before: nothing may start from them then.
 */
export const AddressCleared = createContext(false);

const NOTHING = new URLSearchParams();

/** The address as a part of the page that is starting may take it. */
export function useStartingQuery() {
  const params = useSearchParams();
  return useContext(AddressCleared) ? NOTHING : params;
}

/**
 * One query parameter as state. It is read once, when the screen opens; after that the state is the source
 * and the URL follows it. `isValid` guards against a hand-edited value, which falls back to `fallback`.
 */
export function useUrlState(
  key: string,
  fallback: string,
  isValid: (value: string) => boolean = () => true,
): [string, (value: string) => void] {
  const initial = useStartingQuery().get(key);
  const [value, setValue] = useState(initial !== null && isValid(initial) ? initial : fallback);
  const set = useCallback(
    (next: string) => {
      setValue(next);
      writeQuery({ [key]: next === fallback ? null : next });
    },
    [key, fallback],
  );
  return [value, set];
}
