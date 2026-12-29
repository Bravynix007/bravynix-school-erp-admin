'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { useInstitutions } from '../institutions/use-institutions';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { eventFieldWords, EVENT_WRITE_ERRORS } from './errors';
import { EventScopeFields } from './event-scope-fields';
import { offeredInstitution } from './event-values';
import type { EventScope, SchoolEvent } from './types';
import { useMoveEvent } from './use-events';

/** The fields a refusal can name. */
const FIELDS = new Set(['institutionId']);
/** The refusals that say the event is not as it was opened. */
const OUT_OF_DATE = new Set(['VERSION_CONFLICT', 'NOT_FOUND']);

/** Moves an event to the whole Society or to one Institution (EVT-06), for an Owner. */
export function EventScopeDialog({ event, onClose }: { event: SchoolEvent; onClose: () => void }) {
  const t = useWords();
  const toast = useSchoolToast();
  const institutions = useInstitutions();
  const move = useMoveEvent(event.id);
  const attempt = useGuardedWrite();
  // What the dialog was opened on. Its version goes with the move, so a change made meanwhile is not written over.
  const [start] = useState(event);
  const [scope, setScope] = useState<EventScope>(start.scope);
  const [chosen, setChosen] = useState(start.institutionId ?? '');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(move.error, eventFieldWords);
  const institutionId = offeredInstitution(institutions.data ?? [], chosen);
  const ready = institutions.data !== undefined;
  const stale = move.error instanceof ApiError && OUT_OF_DATE.has(move.error.code);
  // Try again goes while the Institutions are read, and the keyboard stays in the dialog.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();

  const submit = () => {
    const problems = formProblems({
      institutionId: scope === 2 && !institutionId && t('errorFieldRequired'),
    });
    if (!form.accept(problems)) return;
    attempt(
      (settled) =>
        move.mutate({ version: start.version, scope, ...(scope === 2 && { institutionId }) }, settled),
      () => {
        onClose();
        toast(t('eventSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={t('eventScopeTitle')}
      submitLabel={t('eventSave')}
      submitDisabled={!ready || stale}
      dismissLabel={t('cancel')}
      write={{ pending: move.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      {/* Takes the keyboard only while there are no fields: a dialog that opens with them starts on the first. */}
      <div ref={box} tabIndex={ready ? undefined : -1} className="rounded-md">
        <div ref={body} className="flex flex-col gap-4">
          {ready ? (
            <EventScopeFields
              ref={focusOnArrival}
              scope={scope}
              onScope={(next) => {
                setScope(next);
                form.edit('institutionId');
              }}
              institutions={institutions.data}
              institutionId={institutionId}
              onInstitution={(id) => {
                setChosen(id);
                form.edit('institutionId');
              }}
              error={form.errorOf('institutionId')}
            />
          ) : institutions.isError ? (
            <ReadFailed error={institutions.error} onRetry={() => void institutions.refetch().then(rescue)} />
          ) : (
            <CardsSkeleton />
          )}
        </div>
      </div>
      <SaveRefused
        error={form.error}
        fields={FIELDS}
        words={EVENT_WRITE_ERRORS}
        stale={OUT_OF_DATE}
        backLabel={t('eventScopeReload')}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}
