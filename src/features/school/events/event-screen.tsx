'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { createElement, Suspense, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { KeyValueList } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { ROLE } from '@/lib/auth/me';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { DetailCard, given } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { StaffOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { EVENT_ERRORS, EVENT_WRITE_ERRORS } from './errors';
import { EventScopeDialog } from './event-scope-dialog';
import { AUDIENCE_WORDS, eventDays, eventIcon, HOLIDAY_TYPE_WORDS, SCOPE_WORDS } from './event-text';
import { eventEditHref, eventsMonthHref } from './events-href';
import type { SchoolEvent } from './types';
import { useDeleteEvent, useEvent } from './use-events';

/** One event or holiday (EVT-03), with what may be done with it (EVT-04 to EVT-06). */
export function EventScreen() {
  return (
    <StaffOnly>
      {(role) => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress owner={role.roleCode === ROLE.societyOwner} />
        </Suspense>
      )}
    </StaffOnly>
  );
}

function FromAddress({ owner }: { owner: boolean }) {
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
  return <Event key={id} id={id} owner={owner} />;
}

/** The title and the way back to the list, on the event's own month once it is known. */
function Heading({ event, actions }: { event?: SchoolEvent; actions?: ReactNode }) {
  const t = useWords();
  const title = event?.title ?? t('eventsTitle');
  return (
    <PageHeader
      title={title}
      actions={actions}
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

function Event({ id, owner }: { id: string; owner: boolean }) {
  const query = useEvent(id);
  const [asked, setAsked] = useState<Asked>(null);
  // An event that was removed is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const read = gone ? undefined : query.data;
  // A dialog stays until it is closed, also when a refusal has shown that the person may no longer change the event:
  // it says why.
  const acting = read !== undefined && (read.canEdit || asked !== null);
  // The keyboard stays on the page when the buttons go, and when Try again does.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(acting);
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      <Heading
        event={read}
        actions={
          acting ? <Actions event={read} owner={owner} asked={asked} setAsked={setAsked} /> : undefined
        }
      />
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

/** The dialog that is open. */
type Asked = 'delete' | 'move' | null;

/** Edit and Delete, and for an Owner where the event belongs. */
function Actions({
  event,
  owner,
  asked,
  setAsked,
}: {
  event: SchoolEvent;
  owner: boolean;
  asked: Asked;
  setAsked: (asked: Asked) => void;
}) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const remove = useDeleteEvent(event.id);
  const oneAtATime = useOneAtATime();
  const close = () => setAsked(null);
  return (
    <>
      {event.canEdit ? (
        <>
          <LinkButton href={eventEditHref(event.id)} variant="secondary">
            {t('eventEdit')}
          </LinkButton>
          {owner ? (
            <Button variant="secondary" onClick={() => setAsked('move')}>
              {t('eventScopeChange')}
            </Button>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => {
              remove.reset();
              setAsked('delete');
            }}
          >
            {t('eventDelete')}
          </Button>
        </>
      ) : null}
      {asked === 'move' ? <EventScopeDialog event={event} onClose={close} /> : null}
      <DeactivateDialog
        open={asked === 'delete'}
        title={t('eventDeleteTitle')}
        consequence={t('eventDeleteMessage')}
        confirmLabel={t('eventDeleteConfirm')}
        pending={remove.isPending}
        error={remove.error}
        words={EVENT_WRITE_ERRORS}
        // Held once it has gone through: the page is on its way out.
        onConfirm={() =>
          oneAtATime((release) =>
            remove.mutate(undefined, {
              onSuccess: () => {
                toast(t('eventDeleted'));
                router.replace(eventsMonthHref(event.startDate));
              },
              onError: release,
            }),
          )
        }
        onCancel={close}
      />
    </>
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
