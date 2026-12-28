'use client';

import { StatusChip } from '@/components/ui/status-chip';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { formatDay } from './format';
import { HomeSection } from './home-section';
import type { HomeEvent } from './types';

/** The next events and holidays the person can see. */
export function EventsCard({ events }: { events: HomeEvent[] }) {
  const t = useWords();
  const language = useLanguage();
  return (
    <HomeSection title={t('homeUpcomingEvents')} empty={t('homeEventsNone')}>
      {events.map((event) => (
        <div key={event.id} className="flex items-start gap-3">
          <p className="w-14 shrink-0 rounded-md bg-sunken py-1 text-center">
            <span className="block text-h3 font-semibold tabular">
              {formatDay(event.startDate, language, { day: 'numeric' })}
            </span>{' '}
            <span className="block text-caption text-ink-secondary">
              {formatDay(event.startDate, language, { month: 'short' })}
            </span>
          </p>
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold break-words">{event.title}</p>
            <p className="text-caption break-words text-ink-secondary">
              {[event.durationLabel, event.venue].filter(Boolean).join(' · ')}
            </p>
            {event.isHoliday ? (
              <StatusChip tone="info" label={t('eventHolidayTag')} className="mt-1" />
            ) : null}
          </div>
        </div>
      ))}
    </HomeSection>
  );
}
