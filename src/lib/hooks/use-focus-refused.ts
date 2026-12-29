import { useEffect, useRef, type RefObject } from 'react';

/** After a refused save, goes to the first field it names: it may be out of sight of the button that sent it. */
export function useFocusRefused<T extends HTMLElement>(error: unknown): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (error) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);
  return ref;
}
