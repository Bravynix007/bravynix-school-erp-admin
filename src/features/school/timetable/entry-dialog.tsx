'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSubjects } from '../subjects/use-subjects';
import { useTimeSlots } from '../time-slots/use-time-slots';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { ENTRY_ERRORS, ENTRY_FIELD_ERRORS } from './errors';
import type { EntryInput, TimetableEntry } from './types';
import { useSaveEntry, useTeachers } from './use-timetable';
import { SCHOOL_DAYS, useDayName } from './week';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['dayOfWeek', 'timeSlotId', 'subjectId', 'staffMemberId']);
/** The refusals that say the entry on screen is not as it is any more. */
const OUT_OF_DATE = new Set(['VERSION_CONFLICT', 'NOT_FOUND']);

/** What the form holds: each is empty until chosen. A break ignores the subject and the teacher. */
interface Fields {
  dayOfWeek: string;
  timeSlotId: string;
  isBreak: boolean;
  subjectId: string;
  staffMemberId: string;
}

/** `chosen` if the form offers it: a period, subject or teacher no longer offered must be chosen again. */
const offered = (chosen: string, among: readonly { id: string }[] | undefined) =>
  among?.some((one) => one.id === chosen) ? chosen : '';

/** Adds an entry to a section's week (TT-02), or changes `entry` (TT-03). */
export function EntryDialog({
  institutionId,
  sectionId,
  entry,
  onClose,
}: {
  institutionId: string;
  sectionId: string;
  entry?: TimetableEntry;
  onClose: () => void;
}) {
  const t = useWords();
  const dayName = useDayName();
  const toast = useSchoolToast();
  const slots = useTimeSlots(institutionId);
  const subjects = useSubjects();
  const teachers = useTeachers(institutionId);
  const save = useSaveEntry(institutionId, sectionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState<Fields>(() => ({
    dayOfWeek: entry ? String(entry.dayOfWeek) : '',
    timeSlotId: entry?.timeSlot.id ?? '',
    isBreak: entry?.isBreak ?? false,
    subjectId: entry?.subject?.id ?? '',
    staffMemberId: entry?.teacher?.id ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, ENTRY_FIELD_ERRORS);

  // Try again goes while the lists are read, and the keyboard stays in the form.
  const [choices, rescue] = useFocusIfLost<HTMLDivElement>();

  const reads = [slots, subjects, teachers];
  const failed = reads.filter((read) => read.isError && !read.data);
  const ready = reads.every((read) => read.data !== undefined) && (slots.data?.length ?? 0) > 0;
  const timeSlotId = offered(fields.timeSlotId, slots.data);
  // A break period takes only a break.
  const breakSlot = slots.data?.some((slot) => slot.id === timeSlotId && slot.isBreak) ?? false;
  const isBreak = fields.isBreak || breakSlot;
  const subjectId = offered(fields.subjectId, subjects.data);
  const staffMemberId = offered(fields.staffMemberId, teachers.data);

  const change = (key: Exclude<keyof Fields, 'isBreak'>, value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key);
  };

  const submit = () => {
    const required = (value: string) => !value && t('errorFieldRequired');
    const problems = formProblems({
      dayOfWeek: required(fields.dayOfWeek),
      timeSlotId: required(timeSlotId),
      subjectId: !isBreak && required(subjectId),
      staffMemberId: !isBreak && required(staffMemberId),
    });
    if (!form.accept(problems)) return;
    const input: EntryInput = {
      dayOfWeek: Number(fields.dayOfWeek),
      timeSlotId,
      isBreak,
      subjectId,
      staffMemberId,
    };
    attempt(
      (settled) => save.mutate({ entry, input }, settled),
      () => {
        onClose();
        toast(t('timetableEntrySaved'));
      },
    );
  };

  // The one the teacher is busy with is named, when the person may see it.
  const clash =
    form.error instanceof ApiError && form.error.code === 'TEACHER_DOUBLE_BOOKED'
      ? (form.error.details.conflict as { sectionName: string; className: string } | undefined)
      : undefined;

  return (
    <FormDialog
      title={entry ? t('timetableEntryEditTitle') : t('timetableEntryAddTitle')}
      submitLabel={t('timetableEntrySave')}
      submitDisabled={!ready}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      {/* Takes the keyboard only while there are no fields: a form that opens with them starts on the first. */}
      <div ref={choices} tabIndex={ready ? undefined : -1} className="rounded-md">
        <div ref={body} className="flex flex-col gap-4">
          {failed.length > 0 ? (
            <ReadFailed
              error={failed[0]!.error}
              words={ENTRY_ERRORS}
              onRetry={() => void Promise.all(failed.map((read) => read.refetch())).then(rescue)}
            />
          ) : slots.data?.length === 0 ? (
            <EmptyState
              title={t('timetableEntryNoPeriodsTitle')}
              description={t('timetableEntryNoPeriodsMessage')}
            />
          ) : !ready ? (
            <CardsSkeleton />
          ) : (
            <>
              <Select
                ref={focusOnArrival}
                label={t('timetableEntryDay')}
                requiredMark
                placeholder={t('staffTeachingChoose')}
                value={fields.dayOfWeek}
                error={form.errorOf('dayOfWeek')}
                options={SCHOOL_DAYS.map((day) => ({ value: String(day), label: dayName(day) }))}
                onChange={(event) => change('dayOfWeek', event.target.value)}
              />
              <Select
                label={t('timetableEntryPeriod')}
                requiredMark
                placeholder={t('staffTeachingChoose')}
                value={timeSlotId}
                error={form.errorOf('timeSlotId')}
                options={slots.data!.map((slot) => ({
                  value: slot.id,
                  label: `${slot.label ?? t('timeSlotName', { number: slot.periodNo })} · ${t(
                    'timeSlotTimes',
                    {
                      start: slot.startTime,
                      end: slot.endTime,
                    },
                  )}`,
                }))}
                onChange={(event) => change('timeSlotId', event.target.value)}
              />
              <Checkbox
                label={t('timetableEntryBreak')}
                hint={t('timetableEntryBreakHelper')}
                checked={isBreak}
                disabled={breakSlot}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setFields((held) => ({ ...held, isBreak: checked }));
                }}
              />
              {isBreak ? null : (
                <>
                  <Select
                    label={t('timetableEntrySubject')}
                    requiredMark
                    placeholder={t('staffTeachingChoose')}
                    value={subjectId}
                    error={form.errorOf('subjectId')}
                    options={subjects.data!.map((subject) => ({ value: subject.id, label: subject.name }))}
                    onChange={(event) => change('subjectId', event.target.value)}
                  />
                  <Select
                    label={t('timetableEntryTeacher')}
                    requiredMark
                    placeholder={t('staffTeachingChoose')}
                    value={staffMemberId}
                    error={form.errorOf('staffMemberId')}
                    options={teachers.data!.map((member) => ({ value: member.id, label: fullName(member) }))}
                    onChange={(event) => change('staffMemberId', event.target.value)}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
      <SaveRefused
        error={form.error}
        fields={FIELDS}
        words={ENTRY_ERRORS}
        message={
          clash
            ? t('errorTimetableTeacherBusyIn', { section: `${clash.className} - ${clash.sectionName}` })
            : undefined
        }
        stale={OUT_OF_DATE}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}
