'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { DateField } from '@/components/ui/date-field';
import { KeyValueList } from '@/components/ui/key-value-list';
import { Select, type SelectOption } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { ReadFailed, retryFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSectionOptions } from '../section-options';
import { useSubjects } from '../subjects/use-subjects';
import { useTeachers } from '../timetable/use-timetable';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { PAPER_ERRORS, paperFieldWords, EXAM_GONE_ERRORS } from './errors';
import { paperSectionName } from './paper-section';
import type { Exam, ExamPaper, PaperStaff } from './types';
import { useSavePaper } from './use-exam-papers';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set([
  'sectionId',
  'subjectId',
  'examDate',
  'startTime',
  'endTime',
  'roomName',
  'maxMarks',
  'passingMarks',
  'subjectTeacherStaffMemberId',
  'invigilatorStaffMemberId',
]);

/** A paper that is gone or was changed is picked again from the datesheet, which has been read again. */
const STALE: ReadonlySet<string> = new Set(['VERSION_CONFLICT', 'NOT_FOUND']);

/** The marks of a paper have at most four digits (1 to 1,000). */
const MARKS = /^\d{0,4}$/;

/** `chosen` if the form offers it, else none: what is no longer offered must be chosen again. */
const offered = (chosen: string, options: SelectOption[]) =>
  options.some((option) => option.value === chosen) ? chosen : '';

/** Adds a paper to the datesheet of `exam`, or changes `paper` (EXM-06, EXM-07). */
export function PaperDialog({
  exam,
  paper,
  sectionId = '',
  onClose,
}: {
  exam: Exam;
  paper?: ExamPaper;
  /** The section a new paper starts in. */
  sectionId?: string;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const sections = useSectionOptions(exam.institutionId);
  const subjects = useSubjects();
  const teachers = useTeachers(exam.institutionId);
  const save = useSavePaper(exam.institutionId, exam.id);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState(() => ({
    sectionId: paper?.sectionId ?? sectionId,
    subjectId: paper?.subject.id ?? '',
    examDate: paper?.examDate ?? '',
    startTime: paper?.startTime ?? '',
    endTime: paper?.endTime ?? '',
    roomName: paper?.roomName ?? '',
    maxMarks: String(paper?.maxMarks ?? 100),
    passingMarks: String(paper?.passingMarks ?? 35),
    subjectTeacherStaffMemberId: paper?.subjectTeacher?.id ?? '',
    invigilatorStaffMemberId: paper?.invigilator?.id ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, paperFieldWords);
  // Try again goes while the lists are read, and the keyboard stays in the form.
  const [choices, rescue] = useFocusIfLost<HTMLDivElement>();

  const sectionChoices = sections.sections.map(({ id, name }) => ({ value: id, label: name }));
  const subjectChoices = (subjects.data ?? []).map(({ id, name }) => ({ value: id, label: name }));
  // The paper's own teacher and invigilator stay offered when they are no longer among the Institution's: a change of
  // room must not take them off the paper.
  const own = [paper?.subjectTeacher, paper?.invigilator].filter((one): one is PaperStaff => !!one);
  const listed = new Set(teachers.data?.map((member) => member.id));
  const people = [
    ...(teachers.data ?? []).map((member) => ({ value: member.id, label: fullName(member) })),
    ...[...new Map(own.filter((one) => !listed.has(one.id)).map((one) => [one.id, one])).values()].map(
      (one) => ({ value: one.id, label: one.displayName }),
    ),
  ];

  const reads = [subjects, teachers];
  const failed = reads.find((query) => query.isError && !query.data);
  const loadError = sections.error ?? failed?.error;
  const ready = sections.ready && subjects.data !== undefined && teachers.data !== undefined;
  const nothingToChoose = !paper && ready && (sectionChoices.length === 0 || subjectChoices.length === 0);
  const usable = ready && !nothingToChoose;

  const field = (key: keyof typeof fields) => ({
    name: key,
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => {
      setFields((held) => ({ ...held, [key]: event.target.value }));
      form.edit(key);
    },
  });
  const marks = (key: 'maxMarks' | 'passingMarks') => {
    const props = field(key);
    return {
      ...props,
      inputMode: 'numeric' as const,
      // A key that would make it something the API cannot take is not taken.
      onChange: (event: { target: { value: string } }) => {
        if (MARKS.test(event.target.value)) props.onChange(event);
      },
    };
  };

  const submit = () => {
    const chosenSection = paper?.sectionId ?? offered(fields.sectionId, sectionChoices);
    const chosenSubject = paper?.subject.id ?? offered(fields.subjectId, subjectChoices);
    const { examDate, startTime, endTime, maxMarks, passingMarks } = fields;
    const teacher = offered(fields.subjectTeacherStaffMemberId, people);
    const invigilator = offered(fields.invigilatorStaffMemberId, people);
    const required = (value: string) => !value && t('errorFieldRequired');
    // Someone picked who is no longer offered is not left off the paper in silence: it is said under their field and
    // nothing is sent. Where a refusal of that field has said so already, the paper is saved without them.
    const withdrawn = (key: 'subjectTeacherStaffMemberId' | 'invigilatorStaffMemberId') =>
      !!fields[key] && !offered(fields[key], people) && !form.errorOf(key) && t('errorReferenceInactive');
    const problems = formProblems({
      sectionId: required(chosenSection),
      subjectId: required(chosenSubject),
      examDate: required(examDate),
      startTime: required(startTime),
      // `HH:MM` sorts as the times do.
      endTime: required(endTime) || (!!startTime && endTime <= startTime && t('errorPaperEndBeforeStart')),
      maxMarks: required(maxMarks) || (Number(maxMarks) === 0 && t('errorPaperMaxMarks')),
      passingMarks:
        required(passingMarks) || (Number(passingMarks) > Number(maxMarks) && t('errorPaperPassingAboveMax')),
      subjectTeacherStaffMemberId: withdrawn('subjectTeacherStaffMemberId'),
      invigilatorStaffMemberId: withdrawn('invigilatorStaffMemberId'),
      // A day typed in part has no value: it is said to be incomplete, not missing.
      ...halfTypedDates(body.current, t('webDateIncomplete')),
    });
    // What the fields show as none holds none from here: it has been said.
    setFields((held) => ({
      ...held,
      subjectTeacherStaffMemberId: teacher,
      invigilatorStaffMemberId: invigilator,
    }));
    if (!form.accept(problems)) return;
    const details = {
      examDate,
      startTime,
      endTime,
      maxMarks: Number(maxMarks),
      passingMarks: Number(passingMarks),
      roomName: fields.roomName.trim() || null,
      subjectTeacherStaffMemberId: teacher || null,
      invigilatorStaffMemberId: invigilator || null,
    };
    attempt(
      (settled) =>
        save.mutate({ paper, sectionId: chosenSection, subjectId: chosenSubject, details }, settled),
      () => {
        onClose();
        toast(t('paperSaved'));
      },
    );
  };

  const fixed = paper ? ` ${t('paperFixedNote')}` : '';
  const note = t('paperExamNote', {
    exam: exam.name,
    start: formatSchoolDate(exam.startDate),
    end: formatSchoolDate(exam.endDate),
  });
  return (
    <FormDialog
      title={paper ? t('paperEditTitle') : t('paperAddTitle')}
      description={note + fixed}
      submitLabel={t('paperSave')}
      submitDisabled={!usable}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      {/* Takes the keyboard only while there are no fields: a form that opens with them starts on the first. */}
      <div ref={choices} tabIndex={usable ? undefined : -1} className="rounded-md">
        {nothingToChoose ? (
          <div>
            <p className="text-body font-semibold">{t('paperNoOptionsTitle')}</p>
            <p className="text-body">{t('paperNoOptionsMessage')}</p>
          </div>
        ) : !ready ? (
          loadError ? (
            <ReadFailed
              error={loadError}
              words={PAPER_ERRORS}
              onRetry={() => void Promise.all([sections.retry(), retryFailed(reads)]).then(rescue)}
            />
          ) : (
            <CardsSkeleton />
          )
        ) : (
          <div ref={body} className="flex flex-col gap-4">
            {/* The section and the subject are fixed once the paper is added. */}
            {paper ? (
              // As words, not fields: the keyboard starts on the first thing that can be changed.
              <KeyValueList
                items={[
                  { label: t('paperSection'), value: paperSectionName(paper) },
                  { label: t('paperSubject'), value: paper.subject.name },
                ]}
              />
            ) : (
              <>
                <Select
                  ref={focusOnArrival}
                  label={t('paperSection')}
                  requiredMark
                  placeholder={t('staffTeachingChoose')}
                  options={sectionChoices}
                  {...field('sectionId')}
                  value={offered(fields.sectionId, sectionChoices)}
                />
                <Select
                  label={t('paperSubject')}
                  requiredMark
                  placeholder={t('staffTeachingChoose')}
                  options={subjectChoices}
                  {...field('subjectId')}
                  value={offered(fields.subjectId, subjectChoices)}
                />
              </>
            )}
            <DateField
              // The first field of a paper that is changed.
              autoFocus={paper !== undefined}
              label={t('paperDate')}
              requiredMark
              min={exam.startDate}
              max={exam.endDate}
              {...field('examDate')}
            />
            <TextField label={t('paperStart')} type="time" requiredMark {...field('startTime')} />
            <TextField label={t('paperEnd')} type="time" requiredMark {...field('endTime')} />
            <TextField label={t('paperRoomLabel')} maxLength={50} {...field('roomName')} />
            <TextField
              label={t('paperMaxMarks')}
              hint={t('paperMaxMarksHelper')}
              requiredMark
              {...marks('maxMarks')}
            />
            <TextField
              label={t('paperPassingMarks')}
              hint={t('paperPassingMarksHelper')}
              requiredMark
              {...marks('passingMarks')}
            />
            <Select
              label={t('paperTeacherLabel')}
              placeholder={t('paperNone')}
              options={people}
              {...field('subjectTeacherStaffMemberId')}
              value={offered(fields.subjectTeacherStaffMemberId, people)}
            />
            <Select
              label={t('paperInvigilatorLabel')}
              placeholder={t('paperNone')}
              options={people}
              {...field('invigilatorStaffMemberId')}
              value={offered(fields.invigilatorStaffMemberId, people)}
            />
          </div>
        )}
      </div>
      <SaveRefused
        error={form.error}
        fields={paper ? new Set([...FIELDS].filter((name) => !/^(section|subject)Id$/.test(name))) : FIELDS}
        words={paper ? PAPER_ERRORS : EXAM_GONE_ERRORS}
        stale={STALE}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}
