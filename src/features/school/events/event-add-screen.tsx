'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { ROLE } from '@/lib/auth/me';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { useAllClassChoices } from '../classes/use-classes';
import { useInstitutions } from '../institutions/use-institutions';
import { backToList } from '../list-href';
import { ReadFailed, retryFailed } from '../read-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { EVENT_WRITE_ERRORS } from './errors';
import { EventForm } from './event-form';
import { eventsMonthHref } from './events-href';
import { useSaveEvent } from './use-events';

/** Events → Add event (EVT-02), for Owners and Institution Admins. */
export function EventAddScreen() {
  return (
    <SetupOnly>
      {(role) => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <AddEvent owner={role.roleCode === ROLE.societyOwner} />
        </Suspense>
      )}
    </SetupOnly>
  );
}

function AddEvent({ owner }: { owner: boolean }) {
  const t = useWords();
  const router = useRouter();
  // The list as it was left.
  const back = backToList('/school/events', useSearchParams().toString());
  const toast = useSchoolToast();
  const institutions = useInstitutions();
  const classes = useAllClassChoices();
  const save = useSaveEvent();
  const oneAtATime = useOneAtATime();
  // Try again goes once the lists are read.
  const [page, rescue] = useFocusIfLost<HTMLDivElement>();

  const header = (
    <PageHeader
      title={t('eventAddTitle')}
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[{ label: t('eventsTitle'), href: back }, { label: t('eventAddTitle') }]}
        />
      }
    />
  );

  const body = () => {
    if (!institutions.data || !classes.data) {
      const failed = [institutions, classes].find((list) => list.isError);
      return failed ? (
        <ReadFailed
          error={failed.error}
          words={EVENT_WRITE_ERRORS}
          onRetry={() => void retryFailed([institutions, classes]).then(rescue)}
        />
      ) : (
        <CardsSkeleton />
      );
    }
    return institutions.data.length === 0 ? (
      <EmptyState title={t('errorEventNoInstitutions')} />
    ) : (
      <EventForm
        owner={owner}
        institutions={institutions.data}
        classes={classes.data}
        saving={save.isPending}
        error={save.error}
        cancelHref={back}
        onSave={(fields, place) =>
          oneAtATime((release) =>
            save.mutate(
              { body: { ...fields, ...place } },
              {
                onSuccess: (saved) => {
                  toast(t('eventSaved'));
                  // On the month the new event starts in, where it is listed.
                  router.replace(eventsMonthHref(saved.startDate));
                },
                onError: release,
              },
            ),
          )
        }
      />
    );
  };
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      {header}
      {body()}
    </div>
  );
}
