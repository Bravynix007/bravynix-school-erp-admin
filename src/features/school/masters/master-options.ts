import type { Translate } from '@/words/words';
import type { MasterEntry } from './masters-api';

/**
 * The options of a shared list for a form. A choice the list no longer offers stays chosen, so saving does not drop it.
 */
export function masterOptions(t: Translate, entries: MasterEntry[] | undefined, chosen: string | null) {
  return [
    ...(chosen && !entries?.some((entry) => entry.id === chosen)
      ? [{ value: chosen, label: entries ? t('masterEntryKept') : t('loading') }]
      : []),
    ...(entries ?? []).map((entry) => ({ value: entry.id, label: entry.name })),
  ];
}
