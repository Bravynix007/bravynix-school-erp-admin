'use client';

import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import type { ErrorWords } from '../errors';
import { useInstitutions } from '../institutions/use-institutions';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { useSubjects } from '../subjects/use-subjects';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { STAFF_ERRORS } from './errors';
import type { StaffMember } from './types';
import { useSetStaffInstitutions, useSetStaffSubjects } from './use-staff';

/** The most subjects, and the most extra Institutions, one staff member can hold (STF-08, STF-10). */
const MAX_CHOICES = 50;

/** The codes STF-08 and STF-10 add (API design 6.8, 10.5). */
const CHOICE_ERRORS: ErrorWords = {
  ...STAFF_ERRORS,
  SUBJECT_ASSIGNED: 'errorSubjectAssigned',
  ADMIN_ACCESS_HELD: 'errorAdminAccessHeld',
  STAFF_BLOCKED: 'errorStaffBlocked',
};

/** The subjects they can teach (STF-08). */
export function StaffSubjects({ member }: { member: StaffMember }) {
  const t = useWords();
  const subjects = useSubjects();
  return (
    <ChoiceCard
      title={t('staffAccessSubjects')}
      helper={t('staffAccessSubjectsHelper')}
      empty={t('staffAccessSubjectsEmpty')}
      saveLabel={t('staffAccessSaveSubjects')}
      list={subjects}
      choices={subjects.data}
      held={member.subjectIds}
      save={useSetStaffSubjects(member.id)}
    />
  );
}

/** The other Institutions they may see (STF-10), which the Society Owner alone chooses. */
export function StaffInstitutions({ member }: { member: StaffMember }) {
  const t = useWords();
  const institutions = useInstitutions();
  return (
    <ChoiceCard
      title={t('staffAccessInstitutions')}
      helper={t('staffAccessInstitutionsHelper')}
      empty={t('staffAccessInstitutionsEmpty')}
      saveLabel={t('staffAccessSaveInstitutions')}
      list={institutions}
      choices={institutions.data?.filter((institution) => institution.id !== member.homeInstitutionId)}
      held={member.institutionIds}
      save={useSetStaffInstitutions(member.id)}
    />
  );
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/**
 * One list to tick from, with its own Save. An entry that is ticked but no longer offered (a subject or an
 * Institution deactivated since) stays in the list, so it can be kept or taken off (DDD 10.5).
 */
function ChoiceCard({
  title,
  helper,
  empty,
  saveLabel,
  list,
  choices,
  held,
  save,
}: {
  title: string;
  helper: string;
  empty: string;
  saveLabel: string;
  /** The read of what can be ticked. */
  list: UseQueryResult<unknown>;
  choices: { id: string; name: string }[] | undefined;
  /** What the record holds. */
  held: string[];
  save: UseMutationResult<unknown, unknown, string[]>;
}) {
  const t = useWords();
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  // What is ticked and not yet saved; `null` while nothing is changed.
  const [draft, setDraft] = useState<string[] | null>(null);
  const ticked = draft ?? held;
  const full = ticked.length >= MAX_CHOICES;
  // A Try again that works goes away, and the keyboard with it.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();

  const toggle = (id: string) => {
    const next = ticked.includes(id) ? ticked.filter((other) => other !== id) : [...ticked, id];
    setDraft(same(next, held) ? null : next);
    save.reset();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft === null) return;
    attempt(
      (settled) => save.mutate(draft, settled),
      () => {
        setDraft(null);
        toast(t('staffAccessSaved'));
      },
    );
  };

  let body;
  if (choices) {
    const offered = [
      ...choices,
      // Ticked, or held and just unticked, but no longer offered.
      ...[...new Set([...held, ...ticked])]
        .filter((id) => !choices.some((choice) => choice.id === id))
        .map((id) => ({ id, name: t('masterEntryKept') })),
    ];
    body =
      offered.length === 0 ? (
        <p className="text-body">{empty}</p>
      ) : (
        <form noValidate onSubmit={submit} aria-label={title} className="flex flex-col items-start gap-3">
          <ul className="flex w-full flex-col">
            {offered.map((choice) => {
              const checked = ticked.includes(choice.id);
              return (
                <li key={choice.id}>
                  <Checkbox
                    label={<span className="wrap-anywhere">{choice.name}</span>}
                    checked={checked}
                    // What is on its way is left as it is: the answer would undo a tick made meanwhile.
                    disabled={save.isPending || (full && !checked)}
                    onChange={() => toggle(choice.id)}
                  />
                </li>
              );
            })}
          </ul>
          {save.error ? <WriteFailed error={save.error} words={CHOICE_ERRORS} /> : null}
          {/* Stays in the tab order with nothing to save, so the keyboard is not thrown to the page after a save. */}
          <Button type="submit" variant="secondary" aria-disabled={draft === null} loading={save.isPending}>
            {saveLabel}
          </Button>
        </form>
      );
  } else if (list.isError) {
    body = (
      <ReadFailed
        error={list.error}
        onRetry={() => {
          void list.refetch().then(rescue);
        }}
      />
    );
  } else {
    body = (
      <div role="status" aria-label={t('loading')}>
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <DetailCard title={title}>
      <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
        <p className="text-caption text-ink-secondary">{helper}</p>
        {choices && list.isError ? <RefreshFailed /> : null}
        {body}
      </div>
    </DetailCard>
  );
}
