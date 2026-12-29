'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { DateField } from '@/components/ui/date-field';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { addDays, todayIst } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { ADD_ERRORS, CHANGE_ERRORS, DIARY_ERRORS } from './errors';
import type { DiaryEntry, DiaryFields } from './types';
import { useDiarySubjects, useSaveEntry } from './use-diary';

/** The most days back an entry can be dated (API design 10.14a, `MAX_BACKDATE_DAYS`). */
const MAX_BACKDATE_DAYS = 7;
/** The longest description DIA-02 takes. */
const MAX_DESCRIPTION = 2000;

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['subjectId', 'description']);
/** The refusals that say the entry on screen is not as it is any more. */
const OUT_OF_DATE = new Set(['VERSION_CONFLICT', 'NOT_FOUND']);

/** Adds an entry to a section's diary (DIA-02), or changes `entry` (DIA-03). */
export function EntryDialog({
  institutionId,
  sectionId,
  day,
  entry,
  onClose,
  onSaved,
}: {
  institutionId: string;
  sectionId: string;
  /** The day of the diary on screen, `YYYY-MM-DD`, which a new entry starts on. */
  day: string;
  entry?: DiaryEntry;
  onClose: () => void;
  onSaved: (saved: DiaryEntry) => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const subjects = useDiarySubjects(institutionId, sectionId);
  const save = useSaveEntry(sectionId);
  const attempt = useGuardedWrite();
  const today = todayIst();
  const earliest = addDays(today, -MAX_BACKDATE_DAYS);
  // An old entry keeps its own day, which a change of its text does not check again.
  const first = entry && entry.diaryDate < earliest ? entry.diaryDate : earliest;
  const [fields, setFields] = useState<DiaryFields>(() => ({
    subjectId: entry?.subject.id ?? '',
    diaryDate: entry?.diaryDate ?? (day < earliest ? today : day),
    description: entry?.description ?? '',
  }));
  const words = entry ? CHANGE_ERRORS : ADD_ERRORS;
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, words);
  const offered = subjects.data;
  // A subject that is no longer offered must be chosen again.
  const subjectId = offered?.some((subject) => subject.id === fields.subjectId) ? fields.subjectId : '';
  const ready = offered !== undefined && offered.length > 0;
  // Try again goes while the subjects are read, and the keyboard stays in the form.
  const [choices, rescue] = useFocusIfLost<HTMLDivElement>();

  const change = (key: keyof DiaryFields, value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key);
  };

  const submit = () => {
    const { diaryDate } = fields;
    const description = fields.description.trim();
    const problems = formProblems({
      subjectId: !subjectId && t('errorFieldRequired'),
      diaryDate:
        (!diaryDate && t('chooseDate')) ||
        (diaryDate > today && t('errorDiaryFuture')) ||
        (diaryDate < first && t('errorDiaryTooOld')),
      description: !description && t('errorFieldRequired'),
    });
    if (!form.accept(problems)) return;
    attempt(
      (settled) => save.mutate({ entry, fields: { subjectId, diaryDate, description } }, settled),
      (saved: DiaryEntry) => {
        onSaved(saved);
        toast(t('diarySaved'));
      },
    );
  };

  return (
    <FormDialog
      title={entry ? t('diaryEditTitle') : t('diaryAddTitle')}
      submitLabel={t('diarySave')}
      submitDisabled={!ready}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      {/* Takes the keyboard only while there are no fields: a form that opens with them starts on the first. */}
      <div ref={choices} tabIndex={ready ? undefined : -1} className="rounded-md">
        <div ref={body} className="flex flex-col gap-4">
          {ready ? (
            <>
              <Select
                ref={focusOnArrival}
                label={t('diarySubject')}
                requiredMark
                placeholder={t('staffTeachingChoose')}
                value={subjectId}
                error={form.errorOf('subjectId')}
                options={offered.map((subject) => ({ value: subject.id, label: subject.name }))}
                onChange={(event) => change('subjectId', event.target.value)}
              />
              <DateField
                label={t('diaryDate')}
                requiredMark
                value={fields.diaryDate}
                min={first}
                max={today}
                error={form.errorOf('diaryDate')}
                onChange={(event) => change('diaryDate', event.target.value)}
              />
              <Textarea
                label={t('diaryDescription')}
                requiredMark
                rows={5}
                maxLength={MAX_DESCRIPTION}
                // What is on its way is what is sent; typing over it would be lost when it arrives.
                readOnly={save.isPending}
                value={fields.description}
                error={form.errorOf('description')}
                onChange={(event) => change('description', event.target.value)}
              />
            </>
          ) : offered ? (
            <InlineAlert tone="info">{t('diaryNoSubjects')}</InlineAlert>
          ) : subjects.isError ? (
            <ReadFailed
              error={subjects.error}
              words={DIARY_ERRORS}
              onRetry={() => void subjects.refetch().then(rescue)}
            />
          ) : (
            <CardsSkeleton />
          )}
        </div>
      </div>
      <SaveRefused
        error={form.error}
        fields={FIELDS}
        words={words}
        stale={OUT_OF_DATE}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}
