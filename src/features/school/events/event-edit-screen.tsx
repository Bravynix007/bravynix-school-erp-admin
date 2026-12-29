'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { ROLE } from '@/lib/auth/me';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { ChosenRecord } from '../chosen-record';
import type { ClassChoice } from '../classes/types';
import { useAllClassChoices } from '../classes/use-classes';
import { EditRecord } from '../edit-record';
import type { InstitutionSummary } from '../institutions/types';
import { useInstitutions } from '../institutions/use-institutions';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { EventForm } from './event-form';
import { eventHref, eventsMonthHref } from './events-href';
import type { SchoolEvent } from './types';
import { useEvent, useSaveEvent } from './use-events';

/** One event → Edit event (EVT-04), for Owners and for an Admin with an event of their Institution. */
export function EventEditScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <ChosenRecord notFound={t('errorEventNotFound')}>
          {(id) => <EditById id={id} owner={role.roleCode === ROLE.societyOwner} />}
        </ChosenRecord>
      )}
    </SetupOnly>
  );
}

function EditById({ id, owner }: { id: string; owner: boolean }) {
  const t = useWords();
  const query = useEvent(id, { readAgain: true });
  const { form, ...edit } = useEditRead(query);
  const institutions = useInstitutions();
  const classes = useAllClassChoices();
  // An Institution's own event names its Institution; one of the whole Society needs any, to send a picture for.
  const needsInstitutions = query.data?.institutionId === null;

  return (
    <>
      <PageHeader
        title={t('eventEditTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              {
                label: t('eventsTitle'),
                href: query.data ? eventsMonthHref(query.data.startDate) : '/school/events',
              },
              ...(query.data ? [{ label: query.data.title, href: eventHref(id) }] : []),
              { label: t('eventEdit') },
            ]}
          />
        }
      />
      <EditRecord
        query={query}
        formRef={form}
        edit={edit}
        lists={needsInstitutions ? [classes, institutions] : [classes]}
        notFound={t('errorEventNotFound')}
      >
        {(event, reload) =>
          event.canEdit ? (
            <EditForm
              event={event}
              owner={owner}
              institutions={institutions.data ?? []}
              classes={classes.data!}
              onReload={reload}
            />
          ) : (
            <EmptyState title={t('errorEventScopeNotAllowed')} />
          )
        }
      </EditRecord>
    </>
  );
}

function EditForm({
  event,
  owner,
  institutions,
  classes,
  onReload,
}: {
  event: SchoolEvent;
  owner: boolean;
  institutions: InstitutionSummary[];
  classes: ClassChoice[];
  onReload: () => Promise<void>;
}) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useSaveEvent();
  const oneAtATime = useOneAtATime();
  // What the form started from. Its version goes with the save, so a change made meanwhile is not written over.
  const [start] = useState(event);
  const href = eventHref(start.id);
  return (
    <EventForm
      existing={start}
      owner={owner}
      institutions={institutions}
      classes={classes}
      saving={save.isPending}
      error={save.error}
      cancelHref={href}
      onReload={() => void onReload()}
      onSave={(fields) =>
        oneAtATime((release) =>
          save.mutate(
            { id: start.id, body: { ...fields, version: start.version } },
            {
              onSuccess: () => {
                toast(t('eventSaved'));
                router.replace(href);
              },
              onError: release,
            },
          ),
        )
      }
    />
  );
}
