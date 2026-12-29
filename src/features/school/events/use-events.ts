'use client';

import { useQuery } from '@tanstack/react-query';
import { addDays } from '@/lib/format/date';
import { addMonths } from '../month-calendar';
import { eventsApi } from './events-api';

const EVENTS_KEY = ['school', 'events'] as const;

/** EVT-01 for one month, `YYYY-MM`. */
export function useEvents(month: string, holidaysOnly: boolean) {
  return useQuery({
    queryKey: [...EVENTS_KEY, 'month', month, holidaysOnly],
    queryFn: () => eventsApi.list(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), holidaysOnly),
  });
}

/** EVT-03. */
export function useEvent(id: string) {
  return useQuery({ queryKey: [...EVENTS_KEY, 'one', id], queryFn: () => eventsApi.get(id) });
}
