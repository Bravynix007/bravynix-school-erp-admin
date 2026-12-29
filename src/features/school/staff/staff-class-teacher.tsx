'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { AcademicYear } from '../academic-years/types';
import type { ErrorWords } from '../errors';
import type { SectionChoice } from '../section-options';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { STAFF_ACCESS_ERRORS } from './errors';
import { ReadCard } from './read-card';
import type { StaffMember } from './types';
import { useSetClassTeacher } from './use-staff';
import { shownYear, useTeachingPlaces } from './use-teaching-places';

/** The codes STF-09 adds (API design 10.5a). */
const CLASS_TEACHER_ERRORS: ErrorWords = {
  ...STAFF_ACCESS_ERRORS,
  CLASS_TEACHER_TAKEN: 'errorClassTeacherTaken',
  NOT_FOUND: 'errorClassTeacherNotFound',
};

/** The section they lead in an academic year of their home Institution (STF-09). */
export function StaffClassTeacher({ member }: { member: StaffMember }) {
  const t = useWords();
  const { read, years, sections } = useTeachingPlaces(member.homeInstitutionId);
  return (
    <ReadCard title={t('staffClassTeacherTitle')} helper={t('staffClassTeacherHelper')} read={read}>
      {years.length === 0 ? (
        <p className="text-body">{t('staffClassTeacherNoYears')}</p>
      ) : (
        <ClassTeacherForm member={member} years={years} sections={sections} />
      )}
    </ReadCard>
  );
}

function ClassTeacherForm({
  member,
  years,
  sections,
}: {
  member: StaffMember;
  years: AcademicYear[];
  sections: SectionChoice[];
}) {
  const t = useWords();
  const save = useSetClassTeacher(member);
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  const [chosenYear, setChosenYear] = useState('');
  // The section chosen and not yet saved, `''` for none; `null` while nothing is changed.
  const [draft, setDraft] = useState<string | null>(null);
  const yearId = shownYear(years, chosenYear);
  const held = member.classTeachers.find((one) => one.academicYearId === yearId)?.sectionId ?? '';
  const sectionId = draft ?? held;
  const changed = sectionId !== held;
  // Led or just un-chosen, but no longer offered: it stays in the list, so it can be kept.
  const gone = [...new Set([held, sectionId])].filter((id) => id && !sections.some((one) => one.id === id));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    attempt(
      (settled) => save.mutate({ academicYearId: yearId, sectionId: sectionId || null }, settled),
      () => {
        setDraft(null);
        toast(t('staffClassTeacherSaved'));
      },
    );
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={t('staffClassTeacherTitle')}
      className="flex flex-col items-start gap-3"
    >
      <Select
        label={t('staffClassTeacherYear')}
        className="w-full"
        options={years.map((year) => ({ value: year.id, label: year.name }))}
        value={yearId}
        disabled={save.isPending}
        onChange={(event) => {
          setChosenYear(event.target.value);
          setDraft(null);
          save.reset();
        }}
      />
      <Select
        label={t('staffClassTeacherSection')}
        className="w-full"
        placeholder={t('staffClassTeacherNone')}
        options={[
          ...sections.map((section) => ({ value: section.id, label: section.name })),
          ...gone.map((id) => ({ value: id, label: t('masterEntryKept') })),
        ]}
        value={sectionId}
        disabled={save.isPending}
        onChange={(event) => {
          // What is chosen is for the year shown: it must not move when another year is made the current one.
          setChosenYear(yearId);
          setDraft(event.target.value);
          save.reset();
        }}
      />
      {save.error ? <WriteFailed error={save.error} words={CLASS_TEACHER_ERRORS} /> : null}
      {/* Stays in the tab order with nothing to save, so the keyboard is not thrown to the page after a save. */}
      <Button type="submit" variant="secondary" wrap aria-disabled={!changed} loading={save.isPending}>
        {t('staffClassTeacherSave')}
      </Button>
    </form>
  );
}
