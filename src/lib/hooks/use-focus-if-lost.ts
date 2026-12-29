import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/**
 * A change can take away the button that made it, which would drop the keyboard to the top of the page. Call the
 * second once that change is shown: if the keyboard is nowhere by then, it goes to the element of the first.
 */
export function useFocusIfLost<T extends HTMLElement>(): [RefObject<T | null>, () => void] {
  const ref = useRef<T>(null);
  const [asked, setAsked] = useState(0);
  // Looked at once what was changed with the call is on the page: a dialog that was closing is gone by then, and may
  // have put the keyboard back itself. A timer alone can fire before React has drawn that; the turn after the drawing
  // also lets in what is drawn from a re-read.
  useEffect(() => {
    if (asked === 0) return;
    const timer = window.setTimeout(() => {
      if (document.activeElement === document.body) ref.current?.focus();
    });
    return () => window.clearTimeout(timer);
  }, [asked]);
  const rescue = useCallback(() => setAsked((times) => times + 1), []);
  return [ref, rescue];
}

/**
 * As `useFocusIfLost`, which it also calls by itself when what was `shown` goes away: what had the keyboard went with
 * it.
 */
export function useFocusWhenGone<T extends HTMLElement>(shown: boolean): [RefObject<T | null>, () => void] {
  const [ref, rescue] = useFocusIfLost<T>();
  const was = useRef(false);
  useEffect(() => {
    if (!shown && was.current) rescue();
    was.current = shown;
  }, [shown, rescue]);
  return [ref, rescue];
}
