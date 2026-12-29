'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { schoolMastersApi, type MasterList } from './masters-api';

/** The API lets an answer be used for five minutes. */
const FRESH_FOR_MS = 5 * 60_000;

/** One shared list, or nothing while the parent it hangs on is not chosen (`null`). */
export function useMasterEntries(list: MasterList | null) {
  return useQuery({
    queryKey: ['school', 'masters', list],
    queryFn: list === null ? skipToken : () => schoolMastersApi.list(list),
    staleTime: FRESH_FOR_MS,
  });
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
