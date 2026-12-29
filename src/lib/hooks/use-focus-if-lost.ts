import { useCallback, useRef, type RefObject } from 'react';

/**
 * A change can take away the button that made it, which would drop the keyboard to the top of the page. Call the
 * second once that change is shown: if the keyboard is nowhere by then, it goes to the element of the first.
 */
export function useFocusIfLost<T extends HTMLElement>(): [RefObject<T | null>, () => void] {
  const ref = useRef<T>(null);
  const rescue = useCallback(() => {
    // After the render and the dialog that are closing, which may put the keyboard back themselves.
    window.setTimeout(() => {
      if (document.activeElement === document.body) ref.current?.focus();
    });
  }, []);
  return [ref, rescue];
}
