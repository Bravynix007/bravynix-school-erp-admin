'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { AcademicYear } from '../academic-years/types';
import { DeactivateDialog } from '../deactivate-dialog';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { sectionName, type SectionChoice } from '../section-options';
import type { Subject } from '../subjects/types';
import { useSubjects } from '../subjects/use-subjects';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { STAFF_ACCESS_ERRORS } from './errors';
import { ReadCard } from './read-card';
import type { StaffMember, TeachingAssignment } from './types';
import { useAssignTeaching, useEndTeaching, useTeaching } from './use-staff';
import { shownYear, useTeachingPlaces } from './use-teaching-places';

/** The codes ASG-01 to ASG-03 add (API design 10.5a). */
const TEACHING_ERRORS: ErrorWords = {
  ...STAFF_ACCESS_ERRORS,
  DUPLICATE: 'errorTeachingDuplicate',
  SUBJECT_NOT_TAUGHT: 'errorSubjectNotTaught',
  NOT_FOUND: 'errorTeachingNotFound',
};

/** The subject and the section of an assignment, as the sentences about it name them. */
const named = ({ subject, section }: TeachingAssignment) => ({
  subject: subject.name,
  section: sectionName(section.className, section.displayName),
});

/** What they teach in an academic year of their home Institution, with a way to add one and to end one. */
export function StaffTeaching({ member }: { member: StaffMember }) {
  const t = useWords();
  const places = useTeachingPlaces(member.homeInstitutionId);
  const subjects = useSubjects();
  const ready = places.read.ready && subjects.data !== undefined;
  const read = {
    ready,
    error: ready ? null : (places.read.error ?? (subjects.isError && !subjects.data ? subjects.error : null)),
    stale: places.read.stale || subjects.isError,
    retry: () => {
      if (subjects.isError) void subjects.refetch();
      places.read.retry();
    },
  };
  return (
    <ReadCard title={t('staffTeachingTitle')} helper={t('staffTeachingHelper')} read={read}>
      {places.years.length === 0 ? (
        <p className="text-body">{t('staffTeachingNoYears')}</p>
      ) : (
        <Teaching
          member={member}
          years={places.years}
          sections={places.sections}
          // Only what is on their own list can be assigned (API design 10.5a).
          subjects={(subjects.data ?? []).filter((subject) => member.subjectIds.includes(subject.id))}
        />
      )}
    </ReadCard>
  );
}

function Teaching({
  member,
  years,
  sections,
  subjects,
}: {
  member: StaffMember;
  years: AcademicYear[];
  sections: SectionChoice[];
  subjects: Subject[];
}) {
  const t = useWords();
  const [chosenYear, setChosenYear] = useState('');
  const yearId = shownYear(years, chosenYear);
  const assignments = useTeaching(member, yearId);
  const assign = useAssignTeaching(member);
  const end = useEndTeaching();
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  const [ending, setEnding] = useState<TeachingAssignment | null>(null);
  const [chosenSection, setChosenSection] = useState('');
  const [chosenSubject, setChosenSubject] = useState('');
  // A choice that is no longer offered is no choice.
  const sectionId = sections.some((one) => one.id === chosenSection) ? chosenSection : '';
  const subjectId = subjects.some((one) => one.id === chosenSubject) ? chosenSubject : '';
  const complete = sectionId !== '' && subjectId !== '' && assignments.data !== undefined;
  // An assignment that is ended takes its button away, and a Try again that works goes away too.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    attempt(
      (settled) =>
        assign.mutate({ staffMemberId: member.id, academicYearId: yearId, sectionId, subjectId }, settled),
      (made: TeachingAssignment) => {
        setChosenSection('');
        setChosenSubject('');
        toast(t('staffTeachingAssigned', named(made)));
      },
    );
  };

  const close = () => {
    setEnding(null);
    end.reset();
    rescue();
  };

  const choose = (set: (id: string) => void) => (event: { target: { value: string } }) => {
    // What is chosen is for the year shown: it must not move when another year is made the current one.
    setChosenYear(yearId);
    set(event.target.value);
    assign.reset();
  };

  let list;
  if (assignments.data) {
    list =
      assignments.data.length === 0 ? (
        <p className="text-body">{t('staffTeachingNone')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {assignments.data.map((assignment) => {
            const { subject, section } = named(assignment);
            return (
              <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <h3 className="text-body font-medium wrap-anywhere">{subject}</h3>
                  <p className="text-caption wrap-anywhere text-ink-secondary">{section}</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`${t('staffTeachingEnd')} ${subject}, ${section}`}
                  onClick={() => setEnding(assignment)}
                >
                  {t('staffTeachingEnd')}
                </Button>
              </li>
            );
          })}
        </ul>
      );
  } else if (assignments.isError) {
    list = (
      <ReadFailed
        error={assignments.error}
        words={TEACHING_ERRORS}
        onRetry={() => {
          void assignments.refetch().then(rescue);
        }}
      />
    );
  } else {
    list = (
      <div role="status" aria-label={t('loading')}>
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  // Without a subject on their list, or a section to put them in, there is nothing to choose.
  const nothing =
    subjects.length === 0
      ? t('staffTeachingNoSubjects')
      : sections.length === 0
        ? t('staffTeachingNoSections')
        : null;

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
      <Select
        label={t('staffTeachingYear')}
        options={years.map((year) => ({ value: year.id, label: year.name }))}
        value={yearId}
        disabled={assign.isPending}
        onChange={choose(setChosenYear)}
      />
      {assignments.data && assignments.isError ? <RefreshFailed /> : null}
      {list}
      {nothing ? (
        <p className="text-body">{nothing}</p>
      ) : (
        <form
          noValidate
          onSubmit={submit}
          aria-label={t('staffTeachingAssign')}
          className="flex flex-col items-start gap-3"
        >
          <Select
            label={t('staffTeachingSection')}
            className="w-full"
            placeholder={t('staffTeachingChoose')}
            options={sections.map((section) => ({ value: section.id, label: section.name }))}
            value={sectionId}
            disabled={assign.isPending}
            onChange={choose(setChosenSection)}
          />
          <Select
            label={t('staffTeachingSubject')}
            className="w-full"
            placeholder={t('staffTeachingChoose')}
            options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))}
            value={subjectId}
            disabled={assign.isPending}
            onChange={choose(setChosenSubject)}
          />
          {assign.error ? <WriteFailed error={assign.error} words={TEACHING_ERRORS} /> : null}
          <Button type="submit" variant="secondary" aria-disabled={!complete} loading={assign.isPending}>
            {t('staffTeachingAssign')}
          </Button>
        </form>
      )}
      {ending ? (
        <DeactivateDialog
          title={t('staffTeachingEndTitle', named(ending))}
          consequence={t('staffTeachingEndMessage')}
          confirmLabel={t('staffTeachingEndAction')}
          pending={end.isPending}
          error={end.error}
          words={TEACHING_ERRORS}
          onConfirm={() =>
            attempt(
              (settled) => end.mutate(ending.id, settled),
              () => {
                toast(t('staffTeachingEnded', named(ending)));
                close();
              },
            )
          }
          onCancel={close}
        />
      ) : null}
    </div>
  );
}
