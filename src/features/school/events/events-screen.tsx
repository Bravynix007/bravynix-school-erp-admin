'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkButton } from '@/components/ui/link-button';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { ROLE } from '@/lib/auth/me';
import { todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState, useWrittenQuery } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { isMonth, MonthStepper } from '../month-calendar';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { StaffOnly } from '../setup-only';
import { EventRow } from './event-row';
import { eventAddHref, eventHref } from './events-href';
import { useEvents } from './use-events';

/** Which of a month's events are listed. */
const FILTERS = ['all', 'holidays'] as const;

/**
 * The events and holidays of a month (PRD 7.12, API design 10.26), earliest first, all of them or only the holidays,
 * for Owners, Institution Admins and Teachers or Staff.
 */
export function EventsScreen() {
  const t = useWords();
  return (
    <StaffOnly>
      {(role) => (
        <>
          <PageHeader
            title={t('eventsTitle')}
            // An Owner and an Admin add events; each event says whether the person may change it.
            actions={role.roleCode === ROLE.teacherStaff ? undefined : <AddEvent />}
          />
          {/* The month and filter are read from the address, which a static export only has in the browser. */}
          <Suspense fallback={<CardsSkeleton />}>
            <Month />
          </Suspense>
        </>
      )}
    </StaffOnly>
  );
}

function AddEvent() {
  const t = useWords();
  return <LinkButton href={eventAddHref(useWrittenQuery())}>{t('eventAdd')}</LinkButton>;
}

function Month() {
  const t = useWords();
  const [month, setMonth] = useUrlState('month', todayIst().slice(0, 7), isMonth);
  const [filter, setFilter] = useUrlState('show', 'all', (value) =>
    (FILTERS as readonly string[]).includes(value),
  );
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <MonthStepper month={month} onChange={setMonth} />
      <div>
        <Tabs
          idPrefix="events"
          label={t('eventsTitle')}
          items={[
            { value: 'all', label: t('eventsFilterAll') },
            { value: 'holidays', label: t('eventsFilterHolidays') },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {FILTERS.map((one) => (
          <TabPanel key={one} idPrefix="events" value={one} active={one === filter}>
            <List month={month} holidaysOnly={one === 'holidays'} />
          </TabPanel>
        ))}
      </div>
    </div>
  );
}

function List({ month, holidaysOnly }: { month: string; holidaysOnly: boolean }) {
  const t = useWords();
  const events = useEvents(month, holidaysOnly);
  // Try again goes once the month is read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
      {events.data && events.isError ? <RefreshFailed /> : null}
      {!events.data ? (
        events.isError ? (
          <ReadFailed error={events.error} onRetry={() => void events.refetch().then(rescue)} />
        ) : (
          <CardsSkeleton />
        )
      ) : events.data.length === 0 ? (
        <EmptyState
          title={t(holidaysOnly ? 'eventsEmptyHolidaysTitle' : 'eventsEmptyTitle')}
          description={t('eventsEmptyMessage')}
        />
      ) : (
        <ul className="divide-y divide-line-subtle overflow-hidden rounded-xl border border-line bg-surface">
          {events.data.map((event) => (
            <li key={event.id} className="min-w-0">
              <EventRow event={event} href={eventHref(event.id)} className="p-4" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
