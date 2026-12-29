'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api/api-error';

/**
 * What a record's edit page starts its form from: a read made since the page opened, not an old copy whose save would
 * be refused. The query is one that reads on mount. A read that fails later leaves the form, and what was typed in it,
 * where it is, unless the record is not there any more.
 */
export function useEditRead<T>(query: UseQueryResult<T>) {
  // Counts the reloads, so that each starts a new form; nothing else replaces what is being typed.
  const [reload, setReload] = useState(0);
  const [read, setRead] = useState(false);
  if (!read && query.isSuccess && query.isFetchedAfterMount) setRead(true);
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  // A new form replaces the Reload button that asked for it: the keyboard goes to its first field.
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reload > 0)
      form.current?.querySelector<HTMLElement>('input:not([readonly]):not([type="file"])')?.focus();
  }, [reload]);
  return {
    /** Undefined until it may be edited. */
    record: read && !gone ? query.data : undefined,
    /** Goes around the form, which takes `key`. */
    form,
    key: reload,
    async startAgain() {
      // Only a read that worked replaces what was typed.
      if ((await query.refetch()).isSuccess) setReload((count) => count + 1);
    },
  };
}
