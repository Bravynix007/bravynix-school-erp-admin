'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { DateField } from '@/components/ui/date-field';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { reveal } from '@/lib/dom/reveal';
import { addDays, formatSchoolDate, todayIst } from '@/lib/format/date';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords, type Translate } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSectionOptions } from '../section-options';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { STUDENT_ERRORS, warningLines } from './errors';
import type { Placement, Student } from './types';
import { useMoveStudent } from './use-students';

/** The codes STU-08 and STU-12 add; a 404 here is nearly always a student deactivated meanwhile. */
const MOVE_ERRORS: ErrorWords = {
  ...STUDENT_ERRORS,
  TARGET_CLASS_BELOW_SOURCE: 'errorTargetClassBelowSource',
  CLASS_UNCHANGED: 'errorClassUnchanged',
  NO_CURRENT_PLACEMENT: 'errorNoCurrentPlacement',
  NOT_FOUND: 'errorStudentNotFound',
};

/** The fields a refusal can name. */
const FIELDS = new Set(['classId', 'sectionId', 'rollNumber', 'effectiveDate']);

/**
 * Moves a student to another section of their class, or gives them another roll number, from a day (STU-08), or puts
 * them in another class for the whole year when they were in the wrong one (STU-12). Only what changed is sent.
 */
export function MoveDialog({
  student,
  placement,
  onClose,
}: {
  student: Student;
  placement: Placement;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const options = useSectionOptions(student.institutionId);
  const save = useMoveStudent(student.id);
  const attempt = useGuardedWrite();
  const [classId, setClassId] = useState(placement.classId);
  const [sectionId, setSectionId] = useState(placement.sectionId);
  const [rollNumber, setRollNumber] = useState(placement.rollNumber);
  const [from, setFrom] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, MOVE_ERRORS);
  // Try again goes while the classes are read, and the keyboard stays in the dialog.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();

  const correcting = classId !== placement.classId;
  const roll = rollNumber.trim();
  const newSection = sectionId !== placement.sectionId ? sectionId : undefined;
  const newRoll = roll !== placement.rollNumber ? roll : undefined;
  const changed = correcting || newSection !== undefined || newRoll !== undefined;
  // A move can be dated tomorrow, so that one made after today's register takes effect the next day. A placement
  // that begins later than that, as a promoted student's does until the new year, takes only its first day.
  const tomorrow = addDays(todayIst(), 1);
  const latest = placement.startDate > tomorrow ? placement.startDate : tomorrow;

  const chooseClass = (id: string) => {
    setClassId(id);
    // Back in the class they are in, their section is chosen again; in another, none yet, and no day, because the
    // class is corrected for the whole year.
    setSectionId(id === placement.classId ? placement.sectionId : '');
    setFrom('');
    form.edit('classId', 'sectionId', 'effectiveDate');
  };

  const submit = () => {
    // A day typed in part has no value, and would move the student today.
    if (!form.accept(formProblems(halfTypedDates(body.current, t('webDateIncomplete'))))) return;
    attempt(
      (settled) =>
        save.mutate(
          correcting
            ? { correction: { classId, sectionId, rollNumber: newRoll } }
            : { move: { sectionId: newSection, rollNumber: newRoll, effectiveDate: from || undefined } },
          settled,
        ),
      (result: unknown) => {
        const { warnings } = result as { warnings: string[] };
        onClose();
        toast([t('studentMoved', { name: fullName(student) }), ...warningLines(t, warnings)].join(' '));
      },
    );
  };

  return (
    <FormDialog
      title={t('studentMoveTitle')}
      submitLabel={t('formSave')}
      submitDisabled={!options.ready || !changed || sectionId === '' || roll === ''}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <p className="text-body wrap-anywhere">
        {[fullName(student), t('studentMoveSince', { date: formatSchoolDate(placement.startDate) })].join(
          ' · ',
        )}
      </p>
      {/* Takes the keyboard only while there are no fields: a dialog that opens with them starts on the first. */}
      <div ref={panel} tabIndex={options.ready ? undefined : -1} className="rounded-md">
        {options.ready ? (
          <div ref={body} className="flex flex-col gap-4">
            <Select
              ref={focusOnArrival}
              label={t('studentClass')}
              requiredMark
              value={classId}
              error={form.errorOf('classId')}
              onChange={(event) => chooseClass(event.target.value)}
              options={options.classes.map((one) => ({ value: one.id, label: one.name }))}
            />
            <Select
              label={t('studentSection')}
              requiredMark
              // Shown while the section they sit in is not one that can be chosen any more.
              placeholder={t('choiceNone')}
              value={sectionId}
              error={form.errorOf('sectionId')}
              onChange={(event) => {
                setSectionId(event.target.value);
                form.edit('sectionId');
              }}
              options={options.sections
                .filter((section) => section.classId === classId)
                .map((section) => ({ value: section.id, label: section.name }))}
            />
            <TextField
              label={t('studentRollNumber')}
              requiredMark
              maxLength={20}
              value={rollNumber}
              error={form.errorOf('rollNumber')}
              onChange={(event) => {
                setRollNumber(event.target.value);
                form.edit('rollNumber');
              }}
            />
            {correcting ? (
              <p className="text-caption text-ink-secondary">{t('studentMoveCorrectHelper')}</p>
            ) : (
              <DateField
                label={t('studentMoveFrom')}
                name="effectiveDate"
                hint={t('studentMoveFromHelper')}
                min={placement.startDate}
                max={latest}
                value={from}
                error={form.errorOf('effectiveDate')}
                onChange={(event) => {
                  setFrom(event.target.value);
                  form.edit('effectiveDate');
                }}
              />
            )}
          </div>
        ) : options.error ? (
          <ReadFailed
            error={options.error}
            notFound={t('errorInstitutionNotFound')}
            onRetry={() => void options.retry().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )}
      </div>
      <MoveRefused t={t} error={form.error} onClose={onClose} />
    </FormDialog>
  );
}

function MoveRefused({ t, error, onClose }: { t: Translate; error: unknown; onClose: () => void }) {
  // STU-08: names the latest day the old section's register was taken with the student in it.
  if (error instanceof ApiError && error.code === 'ATTENDANCE_TAKEN') {
    const day = error.details.attendanceDate;
    return (
      <div ref={reveal}>
        <ErrorBanner
          message={
            typeof day === 'string'
              ? t('errorStudentMoveAttendanceTaken', { date: formatSchoolDate(day) })
              : t('errorStudentMoveAttendanceTakenNoDay')
          }
          code={error.code}
        />
      </div>
    );
  }
  return <SaveRefused error={error} fields={FIELDS} words={MOVE_ERRORS} onBackToList={onClose} />;
}
