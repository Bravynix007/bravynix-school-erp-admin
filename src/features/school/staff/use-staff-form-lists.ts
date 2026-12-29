'use client';

import { useMasterEntries } from '../masters/use-masters';

/** The lists the staff form offers. */
export function useStaffFormLists() {
  return {
    categories: useMasterEntries({ type: 'class-categories' }),
    designations: useMasterEntries({ type: 'designations' }),
  };
}
