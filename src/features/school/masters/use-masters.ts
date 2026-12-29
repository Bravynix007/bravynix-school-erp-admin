'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { schoolMastersApi, type MasterList } from './masters-api';

/** Everything read of the shared lists starts with this. */
export const MASTERS_KEY = ['school', 'masters'] as const;

/** The API lets an answer be used for five minutes. */
export const FRESH_FOR_MS = 5 * 60_000;

/** One shared list, or nothing while the parent it hangs on is not chosen (`null`). */
export function useMasterEntries(list: MasterList | null) {
  return useQuery({
    queryKey: [...MASTERS_KEY, list],
    queryFn: list === null ? skipToken : () => schoolMastersApi.list(list),
    staleTime: FRESH_FOR_MS,
  });
}

/** The country a form sends: the one chosen, or the only one there is while none has been (`undefined`). */
export function useCountryChoice(chosen: string | null | undefined) {
  const countries = useMasterEntries({ type: 'countries' });
  const sole = countries.data?.length === 1 ? countries.data[0]!.id : null;
  return {
    /** A form is not sent before the countries are read: the place goes with the rest. */
    ready: countries.data !== undefined,
    countryId: chosen === undefined ? sole : chosen,
  };
}

/** The places of an address as they are read out, "Bengaluru, Karnataka, India"; '' until their lists are read. */
function usePlaceNames({
  countryId,
  stateId,
  cityId,
}: {
  countryId: string | null;
  stateId: string | null;
  cityId: string | null;
}): string {
  const countries = useMasterEntries(countryId ? { type: 'countries' } : null);
  const states = useMasterEntries(countryId && stateId ? { type: 'states', countryId } : null);
  const cities = useMasterEntries(stateId && cityId ? { type: 'cities', stateId } : null);
  const name = (list: typeof countries, id: string | null) =>
    list.data?.find((entry) => entry.id === id)?.name;
  return [name(cities, cityId), name(states, stateId), name(countries, countryId)].filter(Boolean).join(', ');
}

/** A whole address as it is read out, a part to a line; '' when nothing of it is given. */
export function useAddressText(address: {
  line1: string | null;
  line2: string | null;
  countryId: string | null;
  stateId: string | null;
  cityId: string | null;
  pincode: string | null;
}): string {
  const places = usePlaceNames(address);
  return [address.line1, address.line2, places, address.pincode].filter(Boolean).join('\n');
}
