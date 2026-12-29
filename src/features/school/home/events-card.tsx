'use client';

import { useWords } from '@/words/words';
import { EventRow } from '../events/event-row';
import { eventHref } from '../events/events-href';
import { HomeSection } from './home-section';
import type { HomeEvent } from './types';

/**
 * The next events and holidays the person can see. `open` is for the staff, whose card leads to each event and to the
 * whole month; a parent has no events pages yet.
 */
export function EventsCard({ events, open }: { events: HomeEvent[]; open: boolean }) {
  const t = useWords();
  return (
    <HomeSection
      title={t('homeUpcomingEvents')}
      empty={t('homeEventsNone')}
      more={open ? { href: '/school/events', label: t('homeSeeAll') } : undefined}
    >
      {events.map((event) => (
        <EventRow key={event.id} event={event} href={open ? eventHref(event.id) : undefined} />
      ))}
    </HomeSection>
  );
}
