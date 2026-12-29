'use client';

import { useMasterEntries } from '../masters/use-masters';

/**
 * The names of the designations and categories a staff record points to; null for one the lists no longer show, and
 * until they are read.
 */
export function useStaffNames() {
  const designations = useMasterEntries({ type: 'designations' });
  const categories = useMasterEntries({ type: 'class-categories' });
  const name = (list: typeof designations, id: string | null) =>
    list.data?.find((entry) => entry.id === id)?.name ?? null;
  return {
    designation: (id: string | null) => name(designations, id),
    category: (id: string) => name(categories, id),
  };
}
