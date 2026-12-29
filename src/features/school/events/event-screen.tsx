'use client';

import { useSearchParams } from 'next/navigation';
import { createElement, Suspense, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { KeyValueList } from '@/components/ui/key-value-list';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DetailCard, given } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { StaffOnly } from '../setup-only';
import { EVENT_ERRORS } from './errors';
import { AUDIENCE_WORDS, eventDays, eventIcon, HOLIDAY_TYPE_WORDS, SCOPE_WORDS } from './event-text';
import { eventsMonthHref } from './events-href';
import type { SchoolEvent } from './types';
import { useEvent } from './use-events';

/** One event or holiday (EVT-03). */
export function EventScreen() {
  return (
    <StaffOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress />
        </Suspense>
      )}
    </StaffOnly>
  );
}

function FromAddress() {
  const t = useWords();
  const id = useSearchParams().get('id');
  if (!id) {
    return (
      <>
        <Heading />
        <EmptyState title={t('errorEventNotFound')} />
      </>
    );
  }
  return <Event key={id} id={id} />;
}

/** The title and the way back to the list, on the event's own month once it is known. */
function Heading({ event }: { event?: SchoolEvent }) {
  const t = useWords();
  const title = event?.title ?? t('eventsTitle');
  return (
    <PageHeader
      title={title}
      status={event?.isHoliday ? <StatusChip tone="info" label={t('eventHolidayTag')} /> : undefined}
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[
            { label: t('eventsTitle'), href: event ? eventsMonthHref(event.startDate) : '/school/events' },
            { label: title },
          ]}
        />
      }
    />
  );
}

function Event({ id }: { id: string }) {
  const query = useEvent(id);
  // Try again goes once the event is read.
  const [page, rescue] = useFocusIfLost<HTMLDivElement>();
  // An event that was removed is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const read = gone ? undefined : query.data;
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      <Heading event={read} />
      {read ? (
        <div className="flex max-w-3xl flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <About event={read} />
          <Facts event={read} />
        </div>
      ) : query.isError ? (
        <ReadFailed
          error={query.error}
          words={EVENT_ERRORS}
          onRetry={() => void query.refetch().then(rescue)}
        />
      ) : (
        <CardsSkeleton />
      )}
    </div>
  );
}

/** The picture and the words the creator wrote. */
function About({ event }: { event: SchoolEvent }) {
  const t = useWords();
  // The address of a picture that did not load: its event is then drawn as one that has none.
  const [broken, setBroken] = useState<string>();
  return (
    <DetailCard>
      {event.image && event.image.url !== broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimiser
        <img
          src={event.image.url}
          alt={t('eventPictureLabel')}
          onError={() => setBroken(event.image!.url)}
          className="mb-4 h-48 w-full rounded-lg bg-sunken object-cover sm:h-64"
        />
      ) : (
        createElement(eventIcon(event), { size: 32, 'aria-hidden': true, className: 'mb-3 text-primary' })
      )}
      <p className="text-body font-semibold break-words">{event.durationLabel}</p>
      {event.description ? (
        <p className="mt-2 text-body break-words whitespace-pre-line">{event.description}</p>
      ) : null}
    </DetailCard>
  );
}

function Facts({ event }: { event: SchoolEvent }) {
  const t = useWords();
  const holidayFor = event.holidayForStudents
    ? t(event.holidayForStaff ? 'eventHolidayForBoth' : 'eventHolidayForStudents')
    : t('eventHolidayForStaff');
  const classes = event.holidayPredefinedClassIds.length;
  return (
    <DetailCard>
      <KeyValueList
        items={given([
          [t('eventWhen'), eventDays(t, event)],
          [t('eventVenue'), event.venue],
          [t('eventAudience'), t(AUDIENCE_WORDS[event.audience])],
          [t('eventScope'), t(SCOPE_WORDS[event.scope])],
          [t('eventHolidayType'), event.holidayType && t(HOLIDAY_TYPE_WORDS[event.holidayType])],
          [t('eventHolidayFor'), event.isHoliday && holidayFor],
          [
            t('eventHolidayClasses'),
            event.holidayForStudents &&
              (classes === 0
                ? t('eventHolidayEveryClass')
                : t('eventHolidaySomeClasses', { count: classes })),
          ],
        ])}
      />
    </DetailCard>
  );
}
