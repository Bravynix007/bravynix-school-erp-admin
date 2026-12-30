'use client';

import type { Route } from 'next';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineAlert } from '@/components/ui/inline-alert';
import { StatusChip } from '@/components/ui/status-chip';
import { TextField } from '@/components/ui/text-field';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { ROLE } from '@/lib/auth/me';
import { reveal } from '@/lib/dom/reveal';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { classroomStudentHref } from '../classroom/classroom-href';
import { ReasonDialog } from '../reason-dialog';
import { RollStudent } from '../roll-student';
import { studentHref } from '../students/student-href';
import { useSchoolToast } from '../toast';
import { useKept } from '../use-kept';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import { LockDialog } from './lock-dialog';
import {
  closesStep,
  entriesOf,
  isChanged,
  linesToSend,
  markField,
  marksErrorMessage,
  MARKS_ERRORS,
  MARKS_SHAPE,
  needsReading,
  underStudents,
  type MarkEntry,
} from './marks';
import { SHEET_STATUS_LOOK } from './sheet-status';
import { SHEET_STATUS, type MarksSheet, type SheetStudent } from './types';
import { useMarksStep, useSaveMarks, type MarksStep } from './use-marks';

const STEP_DONE = {
  lock: 'marksLockedDone',
  cancel: 'marksCancelledDone',
  unlock: 'marksUnlockedDone',
} as const;

/** What was typed, and the sheet it was typed over. */
interface Typed {
  over: string;
  entries: Record<string, MarkEntry>;
}

/** Which sheet rows were typed over: a sheet read again with other marks or another roll starts from what it says. */
const saying = (sheet: MarksSheet) =>
  JSON.stringify([
    sheet.sheet?.id,
    sheet.sheet?.version,
    sheet.roster.map((student) => student.studentEnrolmentId),
  ]);

/**
 * A paper's roll with a box for each student's marks and an Absent tick, saved as a Draft, submitted for checking and
 * corrected while Submitted. Tab goes through the boxes and ticks; Enter goes down the boxes. An Owner or an Admin also
 * verifies and locks the sheet or cancels it, and an Owner unlocks a locked one (EXM-15, EXM-16, EXM-24).
 */
export function MarksForm({
  paperId,
  role,
  sheet,
  reading,
  onReadAgain,
}: {
  paperId: string;
  /** Who is looking. */
  role: number;
  sheet: MarksSheet;
  /** The sheet is being read again. */
  reading: boolean;
  onReadAgain: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const save = useSaveMarks(paperId);
  const step = useMarksStep(paperId);
  // Which of an admin's steps is being asked about.
  const [asking, setAsking] = useState<MarksStep['step']>();
  const { kept, keep } = useKept<Typed>('marks', paperId);
  const [typed, setTyped] = useState(kept);
  const unsaved = useMemo(
    () => underStudents(t, save.error, save.variables?.lines ?? [], sheet.paper.maxMarks),
    [t, save.error, save.variables, sheet.paper.maxMarks],
  );
  const refused = unsaved ?? (closesStep(step.error) ? step.error : null);
  const { body, ...form } = useSchoolForm<HTMLUListElement>(refused);
  // Where the keyboard goes when a save takes away the button that made it.
  const [whole, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const actions = useRef<HTMLDivElement>(null);

  const over = saying(sheet);
  // What was typed over another sheet goes for good: a cancelled one reads like one never saved, which was typed over.
  if (typed && typed.over !== over) setTyped(undefined);
  const stored = entriesOf(sheet);
  const entries = { ...stored, ...typed?.entries };
  const info = sheet.sheet;
  const status = info ? SHEET_STATUS_LOOK[info.sheetStatus] : undefined;
  const submitted = info?.sheetStatus === SHEET_STATUS.submitted;
  const locked = info?.sheetStatus === SHEET_STATUS.locked;
  const editable = !info || info.sheetStatus === SHEET_STATUS.draft || submitted;
  const busy = save.isPending || step.isPending || reading;
  const teacher = role === ROLE.teacherStaff;
  const owner = role === ROLE.societyOwner;
  // A Submitted sheet is what an admin verifies: what is saved, so a change not yet saved holds the lock back.
  const locking = submitted && !teacher;
  const dirty =
    locking &&
    sheet.roster.some((student) =>
      isChanged(entries[student.studentEnrolmentId]!, stored[student.studentEnrolmentId]!),
    );

  // What was said of an earlier change goes when another starts.
  const forget = () => {
    save.reset();
    step.reset();
    form.accept(null);
  };

  const change = (studentEnrolmentId: string, entry: MarkEntry) => {
    if (busy) return;
    form.edit(markField(studentEnrolmentId));
    setTyped({ over, entries: { ...typed?.entries, [studentEnrolmentId]: entry } });
  };

  const send = (submit: boolean) => {
    if (busy) return;
    // A Submitted sheet is whole already: a correction leaves nobody without marks.
    const { lines, problems } = linesToSend(t, sheet, entries, submit || submitted);
    attempt<MarksSheet>(
      (settled) => {
        // Inside the guard: forgetting the last answer while a write runs would drop that write's.
        step.reset();
        if (form.accept(problems)) {
          save.mutate({ lines: lines!, version: info?.version, submit }, settled);
        } else {
          settled.onError();
        }
      },
      () => {
        keepFocus();
        toast(t(submit ? 'marksSubmitted' : 'marksSaved'));
      },
    );
  };

  // What was typed stays until another sheet arrives: a read that fails takes nothing away.
  const readAgain = () => {
    forget();
    onReadAgain();
  };

  // Their buttons take no press while anything is on its way.
  const ask = (what: MarksStep['step']) => {
    forget();
    setAsking(what);
  };

  // Asking again starts from what `forget` leaves, so closing has nothing of its own to drop.
  const closeQuestion = () => setAsking(undefined);

  const take = (asked: { step: 'lock' } | { step: 'cancel' | 'unlock'; reason: string }) => {
    attempt(
      (settled) => {
        step.reset();
        step.mutate(
          { sheetId: info!.id, version: info!.version, ...asked },
          {
            onSuccess: settled.onSuccess,
            onError: (error) => {
              settled.onError();
              // What is about the sheet as it stands is said with the sheet; any other stays in the question.
              if (closesStep(error)) {
                setAsking(undefined);
                keepFocus();
              }
            },
          },
        );
      },
      () => {
        setAsking(undefined);
        keepFocus();
        toast(t(STEP_DONE[asked.step]));
      },
    );
  };

  // The bar grows with what it says, such as a long sentence on a narrow screen. What has the keyboard in the roll
  // is kept clear of all of it (WCAG 2.4.11).
  const hasBar = editable || (locked && owner);
  useEffect(() => {
    const bar = actions.current;
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const roll = body.current!;
    const observer = new ResizeObserver(() => {
      roll.style.setProperty('--foot-bar', `${Math.ceil(bar.getBoundingClientRect().height) + 16}px`);
      const at = document.activeElement;
      if (at && roll.contains(at)) at.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(bar);
    return () => observer.disconnect();
  }, [hasBar, body]);

  /** Enter goes to the next box that can be typed in, Shift+Enter to the one before, and past the last to the save. */
  const move = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    // A key that is held down would run down the roll.
    if (event.repeat) return;
    const boxes = [...body.current!.querySelectorAll<HTMLInputElement>('input[data-mark]:not(:disabled)')];
    const next = boxes[boxes.indexOf(event.currentTarget) + (event.shiftKey ? -1 : 1)];
    if (next) {
      next.focus();
      next.select();
    } else if (!event.shiftKey) {
      // The save, never Submit: one press too many then tells no one that the marks are ready.
      actions.current?.querySelector<HTMLElement>('[data-save]')?.focus();
    }
  };

  return (
    <div ref={whole} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      <p className="text-caption text-ink-secondary">
        {t('paperMarks', { max: sheet.paper.maxMarks, passing: sheet.paper.passingMarks })}
      </p>
      <div className="flex flex-wrap gap-2">
        <StatusChip
          tone={status?.tone ?? 'neutral'}
          label={t((status?.word ?? 'marksStatusNotStarted') as 'errorGeneric')}
        />
        {info?.lockedBy ? (
          <StatusChip tone="neutral" wrap label={t('marksVerifiedBy', { name: info.lockedBy.displayName })} />
        ) : null}
        {info && editable && !teacher ? (
          <Button
            variant="tertiary"
            size="sm"
            className="ml-auto"
            aria-disabled={busy || undefined}
            onClick={() => ask('cancel')}
          >
            {t('marksCancelSheet')}
          </Button>
        ) : null}
      </div>
      {status?.note ? <InlineAlert tone="info">{t(status.note as 'errorGeneric')}</InlineAlert> : null}
      <ul
        ref={body}
        className="divide-y divide-line rounded-lg border border-line bg-surface [&_a]:scroll-mb-(--foot-bar,8rem) [&_input]:scroll-mb-(--foot-bar,8rem)"
        // WebKit's own scroll to what takes the keyboard leaves the margin out, and so the box under the bar. Not for
        // a press on a tick or a name, which a scroll under the pointer would lose.
        onFocus={(event) => {
          if (event.target.matches(':focus-visible')) event.target.scrollIntoView({ block: 'nearest' });
        }}
      >
        {sheet.roster.map((student) => (
          <Row
            key={student.studentEnrolmentId}
            student={student}
            entry={entries[student.studentEnrolmentId]!}
            maxMarks={sheet.paper.maxMarks}
            editable={editable}
            busy={busy}
            error={form.errorOf(markField(student.studentEnrolmentId))}
            href={(teacher ? classroomStudentHref : studentHref)(student.studentId)}
            onChange={(entry) => change(student.studentEnrolmentId, entry)}
            onKeyDown={move}
            onLeave={() => {
              if (typed) keep(typed);
            }}
          />
        ))}
      </ul>
      {/* Above the bar and not in it, which would cover the boxes the keyboard reaches. */}
      {form.error ? (
        <div className="*:scroll-mb-32">
          {form.error === refused ? (
            <WriteFailed
              error={refused}
              message={marksErrorMessage(t, refused)}
              action={
                needsReading(refused) ? (
                  <Button variant="secondary" size="sm" onClick={readAgain}>
                    {t('marksReload')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            // Found before anything was sent: there is no code to quote.
            <div ref={reveal}>
              <InlineAlert tone="error">{marksErrorMessage(t, form.error)}</InlineAlert>
            </div>
          )}
        </div>
      ) : null}
      {hasBar ? (
        // Stays at the foot of the screen, so that a long roll can be saved from anywhere in it.
        <div
          ref={actions}
          data-foot-bar
          className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-line bg-canvas py-3"
        >
          {dirty && !form.error ? <InlineAlert tone="info">{t('marksSaveBeforeLock')}</InlineAlert> : null}
          <div className="flex flex-wrap gap-2">
            {locked ? (
              <Button aria-disabled={busy || undefined} onClick={() => ask('unlock')}>
                {t('marksUnlock')}
              </Button>
            ) : submitted ? (
              // Keyed, so that the button that submitted does not turn into another under a second press.
              <>
                {locking ? (
                  <Button key="lock" aria-disabled={busy || dirty || undefined} onClick={() => ask('lock')}>
                    {t('marksLock')}
                  </Button>
                ) : null}
                <Button
                  key="changes"
                  data-save
                  variant={locking ? 'secondary' : 'primary'}
                  loading={save.isPending}
                  aria-disabled={busy || undefined}
                  onClick={() => send(false)}
                >
                  {t('marksSaveChanges')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  key="submit"
                  loading={save.isPending && save.variables.submit}
                  aria-disabled={busy || undefined}
                  onClick={() => send(true)}
                >
                  {t('marksSubmit')}
                </Button>
                <Button
                  key="draft"
                  data-save
                  variant="secondary"
                  loading={save.isPending && !save.variables.submit}
                  aria-disabled={busy || undefined}
                  onClick={() => send(false)}
                >
                  {t('marksSaveDraft')}
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
      {asking === 'lock' ? (
        <LockDialog
          pending={step.isPending}
          error={step.error}
          onConfirm={() => take({ step: 'lock' })}
          onClose={closeQuestion}
        />
      ) : null}
      {asking === 'cancel' ? (
        <ReasonDialog
          title={t('marksCancelTitle')}
          message={t('marksCancelMessage')}
          label={t('marksCancelReason')}
          confirmLabel={t('marksCancelConfirm')}
          dismissLabel={t('marksKeep')}
          tooShort={t('marksCancelReasonShort')}
          words={MARKS_ERRORS}
          pending={step.isPending}
          error={step.error}
          onConfirm={(reason) => take({ step: 'cancel', reason })}
          onClose={closeQuestion}
        />
      ) : null}
      {asking === 'unlock' ? (
        <ReasonDialog
          title={t('marksUnlockTitle')}
          message={t('marksUnlockMessage')}
          label={t('marksUnlockReason')}
          confirmLabel={t('marksUnlockConfirm')}
          tooShort={t('marksUnlockReasonShort')}
          tone="primary"
          words={MARKS_ERRORS}
          pending={step.isPending}
          error={step.error}
          onConfirm={(reason) => take({ step: 'unlock', reason })}
          onClose={closeQuestion}
        />
      ) : null}
    </div>
  );
}

/** One student of the roll: who they are, their marks and whether they were absent. */
function Row({
  student,
  entry,
  maxMarks,
  editable,
  busy,
  error,
  href,
  onChange,
  onKeyDown,
  onLeave,
}: {
  student: SheetStudent;
  entry: MarkEntry;
  maxMarks: number;
  editable: boolean;
  busy: boolean;
  error: string | undefined;
  /** The page the student's name opens. */
  href: Route;
  onChange: (entry: MarkEntry) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** The name was followed, away from this page. */
  onLeave: () => void;
}) {
  const t = useWords();
  const nameId = useId();
  const outOfId = useId();
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 p-4">
      <RollStudent student={student} href={href} nameId={nameId} onLeave={onLeave} />
      {/* The tick goes under the box where the two do not fit side by side, rather than break its word. */}
      <div className="flex flex-wrap items-start gap-x-4">
        <TextField
          data-mark
          label={t('marksFieldLabel')}
          hideLabel
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="next"
          className="w-44"
          inputClassName="text-right tabular"
          aria-describedby={`${nameId} ${outOfId}`}
          suffix={<span id={outOfId}>{t('marksOutOf', { max: maxMarks })}</span>}
          value={entry.marks}
          error={error}
          disabled={!editable || entry.isAbsent}
          // Not disabled while a save is on its way, which would drop the keyboard.
          readOnly={busy}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            const marks = event.target.value.trim();
            if (MARKS_SHAPE.test(marks)) onChange({ marks, isAbsent: false });
          }}
        />
        <Checkbox
          className="shrink-0"
          label={t('marksAbsent')}
          aria-describedby={nameId}
          checked={entry.isAbsent}
          disabled={!editable}
          aria-disabled={busy || undefined}
          // Absent has no marks, so what was typed goes with the tick.
          onChange={(event) => onChange({ marks: '', isAbsent: event.target.checked })}
        />
      </div>
    </li>
  );
}
