'use client';

import { Select } from '@/components/ui/select';
import { useWords } from '@/words/words';
import { ReadFailed } from '../read-failed';
import type { MasterEntry } from './masters-api';
import { useMasterEntries } from './use-masters';

export interface Place {
  countryId: string | null;
  stateId: string | null;
  cityId: string | null;
}

export type PlaceErrors = Partial<Record<keyof Place, string>>;

/**
 * The country, state and city of an address. A state belongs to its country and a city to its state, so choosing
 * another one empties what hangs on it. A choice the lists no longer offer stays chosen, so saving does not drop it.
 */
export function PlaceFields({
  value,
  onChange,
  errors,
  className,
}: {
  value: Place;
  onChange: (next: Place, changed: keyof Place) => void;
  errors: PlaceErrors;
  className?: string;
}) {
  const t = useWords();
  const countries = useMasterEntries({ type: 'countries' });
  const states = useMasterEntries(value.countryId ? { type: 'states', countryId: value.countryId } : null);
  const cities = useMasterEntries(value.stateId ? { type: 'cities', stateId: value.stateId } : null);
  const failed = [countries, states, cities].find((list) => list.isError);

  const options = (entries: MasterEntry[] | undefined, chosen: string | null) => [
    ...(chosen && !entries?.some((entry) => entry.id === chosen)
      ? [{ value: chosen, label: entries ? t('masterEntryKept') : t('loading') }]
      : []),
    ...(entries ?? []).map((entry) => ({ value: entry.id, label: entry.name })),
  ];
  const none = t('institutionBoardNone');

  return (
    <>
      <Select
        label={t('placeCountry')}
        className={className}
        placeholder={none}
        options={options(countries.data, value.countryId)}
        value={value.countryId ?? ''}
        error={errors.countryId}
        onChange={(event) =>
          onChange({ countryId: event.target.value || null, stateId: null, cityId: null }, 'countryId')
        }
      />
      <Select
        label={t('placeState')}
        className={className}
        placeholder={none}
        options={options(states.data, value.stateId)}
        value={value.stateId ?? ''}
        error={errors.stateId}
        disabled={value.countryId === null}
        onChange={(event) =>
          onChange({ ...value, stateId: event.target.value || null, cityId: null }, 'stateId')
        }
      />
      <Select
        label={t('placeCity')}
        className={className}
        placeholder={none}
        options={options(cities.data, value.cityId)}
        value={value.cityId ?? ''}
        error={errors.cityId}
        disabled={value.stateId === null}
        onChange={(event) => onChange({ ...value, cityId: event.target.value || null }, 'cityId')}
      />
      {failed ? (
        <div className="sm:col-span-2">
          <ReadFailed error={failed.error} onRetry={() => void failed.refetch()} />
        </div>
      ) : null}
    </>
  );
}
