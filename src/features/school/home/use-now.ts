'use client';

import { useEffect, useState } from 'react';

/** The time now, read again at every minute and when the tab is looked at again. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const read = () => setNow(new Date());
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          read();
          schedule();
        },
        60_000 - (Date.now() % 60_000),
      );
    };
    schedule();
    // A tab in the background can miss its timer.
    document.addEventListener('visibilitychange', read);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', read);
    };
  }, []);
  return now;
}
