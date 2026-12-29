'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { ProgressBar } from '@/components/ui/progress';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { formatInstant } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite, type Settled } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ownErrorMessage } from '../errors';
import { fullName } from '../display-name';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { MarkButtons } from './mark-buttons';
import { ACTION_ERRORS, MARKS, OUT_OF_DATE, REGISTER_ERRORS } from './marks';
import type { Mark, Roster, RosterStudent } from './types';
import {
  useCorrectRegister,
  useKeptMarks,
  useRoster,
  useSubmitRegister,
  useVoidRegister,
} from './use-attendance';
import { VoidDialog } from './void-dialog';

/** The marks set over one reading of the roll: a fresh reading starts from what it says. */
interface Marked {
  over: Roster;
  marks: Record<string, Mark>;
}

/** What a roll says, to tell whether it is still the one that marks were set over. */
const saying = (roll: Roster) =>
  JSON.stringify([
    roll.existingSession?.id,
    roll.existingSession?.version,
    roll.students.map((student) => [student.studentEnrolmentId, student.attendanceStatus]),
  ]);

/** A sentence with `part` of it, such as a date, kept on one line. */
function keptWhole(sentence: string, part: string) {
  const [before, ...after] = sentence.split(part);
  return (
    <>
      {before}
      <span className="whitespace-nowrap">{part}</span>
      {after.join(part)}
    </>
  );
}

/** A section's students on a day, with their marks, and what may be done with the day (API design 10.10 to 10.12a). */
export function RegisterRoll({
  sectionId,
  day,
  mayMark,
  mayVoid,
  studentHref,
}: {
  sectionId: string;
  day: string;
  /** The page a student's name opens. */
  studentHref: (id: string) => Route;
  /** Whether the person may take and correct registers at this Institution. */
  mayMark: boolean;
  mayVoid: boolean;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const roster = useRoster(sectionId, day);
  const submit = useSubmitRegister(sectionId, day);
  const correct = useCorrectRegister(sectionId, day);
  const voiding = useVoidRegister(sectionId, day);
  const keyForSend = useIdempotencyKey(submit.error);
  const [marked, setMarked] = useState<Marked>();
  const [asking, setAsking] = useState(false);
  // Where the keyboard goes when a change takes away the button that made it.
  const [whole, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const { kept, keep } = useKeptMarks(sectionId, day);
  // Marks kept from before go back on the roll once it is read, if it still says what they were set over.
  const [returning, setReturning] = useState(kept);
  if (returning && roster.data) {
    setReturning(undefined);
    if (returning.over === saying(roster.data)) setMarked({ over: roster.data, marks: returning.marks });
  }

  if (roster.isPending || roster.isError) {
    return (
      // The same element as holds the roll, so that the keyboard has somewhere to be while there is none.
      <div ref={whole} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
        {roster.isPending ? (
          <CardsSkeleton />
        ) : (
          <ReadFailed
            error={roster.error}
            words={REGISTER_ERRORS}
            onRetry={() => void roster.refetch().then(keepFocus)}
          />
        )}
      </div>
    );
  }

  const roll = roster.data;
  const taken = roll.existingSession;
  const marks = marked?.over === roll ? marked.marks : {};
  const markOf = (student: RosterStudent) => marks[student.studentEnrolmentId] ?? student.attendanceStatus;
  // A roll with no register that cannot be marked shows only why: everyone would read as Present.
  const shown = taken !== null || roll.canMark;
  const editable = mayMark && shown;
  const busy = submit.isPending || correct.isPending || voiding.isPending;
  const changes = roll.students
    .filter((student) => markOf(student) !== student.attendanceStatus)
    .map((student) => ({
      studentEnrolmentId: student.studentEnrolmentId,
      attendanceStatus: markOf(student),
    }));
  // A refusal of the void that says the roll is out of date is shown with the roll; any other stays in the dialog.
  const stale = voiding.error instanceof ApiError && OUT_OF_DATE.has(voiding.error.code);
  const refused = submit.error ?? correct.error ?? (stale ? voiding.error : null);
  const forget = () => {
    submit.reset();
    correct.reset();
    voiding.reset();
  };
  // A press changes nothing while a write is under way, even one that lands before its buttons are disabled:
  // forgetting the last answer then would drop the running write's, which would hold every later one.
  const whenIdle = (change: () => void) =>
    attempt<void>(({ onSuccess }) => {
      forget();
      change();
      onSuccess();
    });
  const done = (message: string) => {
    keepFocus();
    toast(message);
  };
  // A refusal can take the button away too, when the roll read again has no register to send or change.
  const rescuing = <T,>(settled: Settled<T>): Settled<T> => ({
    onSuccess: settled.onSuccess,
    onError: () => {
      keepFocus();
      settled.onError();
    },
  });

  const send = () => {
    const body = {
      sectionId,
      attendanceDate: day,
      rosterCount: roll.students.length,
      exceptions: roll.students
        .filter((student) => markOf(student) !== 1)
        .map((student) => ({
          studentEnrolmentId: student.studentEnrolmentId,
          attendanceStatus: markOf(student),
        })),
    };
    // The same send, after an answer that was lost, finds the first one done; a new reading or mark is another.
    const key = keyForSend(`${roster.dataUpdatedAt}:${JSON.stringify(body)}`);
    attempt<{ rosterCount: number }>(
      (settled) => {
        forget();
        submit.mutate({ body, key }, rescuing(settled));
      },
      ({ rosterCount }) => done(t('attendanceSubmitted', { count: rosterCount })),
    );
  };

  const save = () => {
    attempt(
      (settled) => {
        forget();
        correct.mutate({ id: taken!.id, version: taken!.version, changes }, rescuing(settled));
      },
      () => done(t('attendanceCorrected')),
    );
  };

  return (
    <div ref={whole} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {refused && !editable ? (
        <InlineAlert tone="error">{ownErrorMessage(t, refused, ACTION_ERRORS)}</InlineAlert>
      ) : null}
      {taken ? (
        <InlineAlert tone="info">
          {keptWhole(
            t('attendanceTakenBy', {
              name: taken.submittedBy.displayName,
              time: formatInstant(taken.submittedAt),
            }),
            formatInstant(taken.submittedAt),
          )}
        </InlineAlert>
      ) : null}
      {!shown ? (
        <InlineAlert tone="info">
          {roll.isHoliday
            ? roll.holidayTitle
              ? t('attendanceHoliday', { title: roll.holidayTitle })
              : t('attendanceHolidayUntitled')
            : t(mayMark ? 'attendanceClosed' : 'attendanceViewOnly')}
        </InlineAlert>
      ) : null}
      {taken && !mayMark ? <InlineAlert tone="info">{t('attendanceViewOnly')}</InlineAlert> : null}
      {shown && roll.students.length === 0 ? (
        <EmptyState title={t('attendanceNoStudentsTitle')} description={t('attendanceNoStudentsMessage')} />
      ) : null}
      {shown && roll.students.length > 0 ? (
        <>
          <Summary marks={roll.students.map(markOf)} />
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {roll.students.map((student) => (
              <Student
                key={student.studentEnrolmentId}
                student={student}
                href={studentHref(student.studentId)}
                mark={markOf(student)}
                editable={editable}
                busy={busy}
                onLeave={() => {
                  if (Object.keys(marks).length > 0) keep({ over: saying(roll), marks });
                }}
                onMark={(mark) =>
                  whenIdle(() =>
                    setMarked({ over: roll, marks: { ...marks, [student.studentEnrolmentId]: mark } }),
                  )
                }
              />
            ))}
          </ul>
        </>
      ) : null}
      {editable && refused ? (
        // Above the bar and not in it, which would cover the marks the keyboard reaches.
        <div className="*:scroll-mb-32">
          <WriteFailed error={refused} words={ACTION_ERRORS} />
        </div>
      ) : null}
      {editable ? (
        // Stays at the foot of the screen, so that a long roll can be sent from anywhere in it.
        <div className="sticky bottom-0 z-10 border-t border-line bg-canvas py-3">
          <div className="flex flex-wrap gap-2">
            {taken ? (
              <>
                <Button
                  loading={correct.isPending}
                  aria-disabled={changes.length === 0 || busy || undefined}
                  onClick={save}
                >
                  {t('attendanceSaveCorrections')}
                </Button>
                {mayVoid ? (
                  <Button
                    variant="secondary"
                    aria-disabled={busy || undefined}
                    onClick={() => whenIdle(() => setAsking(true))}
                  >
                    {t('attendanceVoid')}
                  </Button>
                ) : null}
              </>
            ) : (
              <Button
                loading={submit.isPending}
                aria-disabled={roll.students.length === 0 || busy || undefined}
                onClick={send}
              >
                {t('attendanceSubmit')}
              </Button>
            )}
          </div>
        </div>
      ) : null}
      {asking ? (
        <VoidDialog
          pending={voiding.isPending}
          error={stale ? null : voiding.error}
          onClose={() => {
            voiding.reset();
            setAsking(false);
          }}
          onVoid={(reason) =>
            attempt(
              (settled) =>
                voiding.mutate(
                  { id: taken!.id, version: taken!.version, reason },
                  {
                    onSuccess: settled.onSuccess,
                    onError: (error) => {
                      settled.onError();
                      // The roll has been read again: the dialog was about the one that is gone.
                      if (error instanceof ApiError && OUT_OF_DATE.has(error.code)) {
                        setAsking(false);
                        keepFocus();
                      }
                    },
                  },
                ),
              () => {
                setAsking(false);
                done(t('attendanceVoided'));
              },
            )
          }
        />
      ) : null}
    </div>
  );
}

/** How many are Present as the marks stand, and each other mark that anyone has. */
function Summary({ marks }: { marks: Mark[] }) {
  const t = useWords();
  const count = (mark: Mark) => marks.filter((one) => one === mark).length;
  const words = t('attendanceSummaryTitle', { present: count(1), total: marks.length });
  const others = MARKS.filter(({ mark }) => mark !== 1 && count(mark) > 0);
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
      <p className="text-h3 font-semibold tabular">{words}</p>
      <ProgressBar value={count(1)} max={marks.length} label={t('attendanceSummaryRing')} valueText={words} />
      {others.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {others.map(({ mark, word, tone }) => (
            <StatusChip
              key={mark}
              tone={tone}
              label={t('attendanceMarkCount', {
                mark: t(word as 'attendanceMarkPresent'),
                count: count(mark),
              })}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One student of the roll: who they are, and their mark as five buttons, or as a chip when it cannot be changed. */
function Student({
  student,
  href,
  mark,
  editable,
  busy,
  onMark,
  onLeave,
}: {
  student: RosterStudent;
  href: Route;
  mark: Mark;
  editable: boolean;
  busy: boolean;
  onMark: (mark: Mark) => void;
  /** The name was followed, away from this page. */
  onLeave: () => void;
}) {
  const t = useWords();
  const nameId = useId();
  const name = fullName(student);
  const chosen = MARKS.find((one) => one.mark === mark);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <span className="flex min-w-0 items-center gap-3">
        <PersonAvatar name={name} photoFileId={student.photoFileId} />
        <span className="min-w-0">
          <Link
            id={nameId}
            href={href}
            // Kept clear of the bar of actions when the keyboard reaches it.
            className="block scroll-mb-32 font-medium wrap-anywhere hover:underline"
            onClick={(event) => {
              // With a key held it opens beside this page, which stays as it is.
              const beside = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
              if (!beside) onLeave();
            }}
          >
            {name}
          </Link>
          <span className="block text-caption text-ink-secondary">
            {t('studentsRoll', { roll: student.rollNumber })}
          </span>
        </span>
      </span>
      {editable ? (
        <MarkButtons student={nameId} selected={mark} busy={busy} onMark={onMark} />
      ) : chosen ? (
        <StatusChip tone={chosen.tone} label={t(chosen.word as 'attendanceMarkPresent')} />
      ) : null}
    </li>
  );
}
