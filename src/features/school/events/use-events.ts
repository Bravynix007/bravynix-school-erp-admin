'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { keepAnswer } from '@/lib/api/keep-answer';
import { addDays } from '@/lib/format/date';
import { STUDENT_KEY } from '../attendance/use-attendance';
import { INSTITUTIONS_KEY } from '../institutions/use-institutions';
import { MASTERS_KEY } from '../masters/use-masters';
import { addMonths } from '../month-calendar';
import { eventsApi } from './events-api';
import type { EventFields, EventPlace, SchoolEvent } from './types';

const EVENTS_KEY = ['school', 'events'] as const;
const LISTS_KEY = [...EVENTS_KEY, 'month'] as const;
const ONES_KEY = [...EVENTS_KEY, 'one'] as const;
const oneKey = (id: string) => [...ONES_KEY, id] as const;

/** EVT-01 for one month, `YYYY-MM`. */
export function useEvents(month: string, holidaysOnly: boolean) {
  return useQuery({
    queryKey: [...LISTS_KEY, month, holidaysOnly],
    queryFn: () => eventsApi.list(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), holidaysOnly),
  });
}

/** EVT-03. `readAgain` asks the server on every visit, for a form that must start from what is stored. */
export function useEvent(id: string, { readAgain = false } = {}) {
  return useQuery({
    queryKey: oneKey(id),
    queryFn: () => eventsApi.get(id),
    refetchOnMount: readAgain ? 'always' : true,
  });
}

/** What else a change to an event shows in: Home's cards, and the students' days a holiday blocks. */
function useReadElsewhere() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['school', 'home'] });
    void queryClient.invalidateQueries({ queryKey: STUDENT_KEY });
  };
}

/**
 * Everything is read again after a change, made or refused: a refusal can say that what is on screen is out of date,
 * and the server may have made a change whose answer was lost.
 */
function useEventChange<T>(change: (input: T) => Promise<SchoolEvent>) {
  const queryClient = useQueryClient();
  const readElsewhere = useReadElsewhere();
  return useMutation({
    mutationFn: change,
    onSuccess: (saved) => keepAnswer(queryClient, oneKey(saved.id), saved),
    onError: () => {
      // A class or an Institution that was chosen may have been taken away.
      void queryClient.invalidateQueries({ queryKey: MASTERS_KEY });
      void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY, exact: true });
      void queryClient.invalidateQueries({ queryKey: ONES_KEY });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: LISTS_KEY });
      readElsewhere();
    },
  });
}

/** EVT-02, or EVT-04 when `id` is given. */
export function useSaveEvent() {
  return useEventChange(
    (
      save:
        | { id: string; body: EventFields & { version: number } }
        | { id?: undefined; body: EventFields & EventPlace },
    ) => (save.id === undefined ? eventsApi.create(save.body) : eventsApi.update(save.id, save.body)),
  );
}

/** EVT-06. */
export function useMoveEvent(id: string) {
  return useEventChange((body: EventPlace & { version: number }) => eventsApi.move(id, body));
}

/** EVT-05. */
export function useDeleteEvent(id: string) {
  const queryClient = useQueryClient();
  const readElsewhere = useReadElsewhere();
  return useMutation({
    mutationFn: () => eventsApi.remove(id),
    onSuccess: () => {
      // Asked again only when it is next opened: the page that is closing must not read it now.
      void queryClient.invalidateQueries({ queryKey: oneKey(id), refetchType: 'none' });
    },
    onError: () => void queryClient.invalidateQueries({ queryKey: oneKey(id) }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: LISTS_KEY });
      readElsewhere();
    },
  });
}
