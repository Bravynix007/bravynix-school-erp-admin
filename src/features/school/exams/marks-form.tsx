'use client';

import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineAlert } from '@/components/ui/inline-alert';
import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { TextField } from '@/components/ui/text-field';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { reveal } from '@/lib/dom/reveal';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords, type WordKey } from '@/words/words';
import { classroomStudentHref } from '../classroom/classroom-href';
import { RollStudent } from '../roll-student';
import { useSchoolToast } from '../toast';
import { useKept } from '../use-kept';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import {
  entriesOf,
  linesToSend,
  markField,
  marksErrorMessage,
  MARKS_SHAPE,
  needsReading,
  underStudents,
  type MarkEntry,
} from './marks';
import { SHEET_STATUS, type MarksSheet, type SheetStudent } from './types';
import { useSaveMarks } from './use-marks';

const STATUS: Record<number, { word: WordKey; tone: StatusTone; note?: WordKey }> = {
  [SHEET_STATUS.draft]: { word: 'marksStatusDraft', tone: 'warning' },
  [SHEET_STATUS.submitted]: { word: 'marksStatusSubmitted', tone: 'info', note: 'marksSubmittedNote' },
  [SHEET_STATUS.locked]: { word: 'marksStatusLocked', tone: 'success', note: 'marksLockedNote' },
  [SHEET_STATUS.cancelled]: { word: 'marksStatusCancelled', tone: 'error', note: 'marksCancelledNote' },
};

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
 * corrected while Submitted. Tab goes through the boxes and ticks; Enter goes down the boxes.
 */
export function MarksForm({
  paperId,
  sheet,
  reading,
  onReadAgain,
}: {
  paperId: string;
  sheet: MarksSheet;
  /** The sheet is being read again. */
  reading: boolean;
  onReadAgain: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const save = useSaveMarks(paperId);
  const { kept, keep } = useKept<Typed>('marks', paperId);
  const [typed, setTyped] = useState(kept);
  const refused = useMemo(
    () => underStudents(t, save.error, save.variables?.lines ?? [], sheet.paper.maxMarks),
    [t, save.error, save.variables, sheet.paper.maxMarks],
  );
  const { body, ...form } = useSchoolForm<HTMLUListElement>(refused);
  // Where the keyboard goes when a save takes away the button that made it.
  const [whole, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const actions = useRef<HTMLDivElement>(null);

  const over = saying(sheet);
  const stored = entriesOf(sheet);
  const entries = typed?.over === over ? { ...stored, ...typed.entries } : stored;
  const info = sheet.sheet;
  const status = info ? STATUS[info.sheetStatus] : undefined;
  const submitted = info?.sheetStatus === SHEET_STATUS.submitted;
  const editable = !info || info.sheetStatus === SHEET_STATUS.draft || submitted;
  const busy = save.isPending || reading;

  const change = (studentEnrolmentId: string, entry: MarkEntry) => {
    if (busy) return;
    form.edit(markField(studentEnrolmentId));
    setTyped({
      over,
      entries: { ...(typed?.over === over ? typed.entries : {}), [studentEnrolmentId]: entry },
    });
  };

  const send = (submit: boolean) => {
    if (busy) return;
    // A Submitted sheet is whole already: a correction leaves nobody without marks.
    const { lines, problems } = linesToSend(t, sheet, entries, submit || submitted);
    attempt<MarksSheet>(
      (settled) => {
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
    save.reset();
    onReadAgain();
  };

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
      </div>
      {status?.note ? <InlineAlert tone="info">{t(status.note as 'errorGeneric')}</InlineAlert> : null}
      <ul ref={body} className="divide-y divide-line rounded-lg border border-line bg-surface">
        {sheet.roster.map((student) => (
          <Row
            key={student.studentEnrolmentId}
            student={student}
            entry={entries[student.studentEnrolmentId]!}
            maxMarks={sheet.paper.maxMarks}
            editable={editable}
            busy={busy}
            error={form.errorOf(markField(student.studentEnrolmentId))}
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
      {editable ? (
        // Stays at the foot of the screen, so that a long roll can be saved from anywhere in it.
        <div ref={actions} data-foot-bar className="sticky bottom-0 z-10 border-t border-line bg-canvas py-3">
          <div className="flex flex-wrap gap-2">
            {submitted ? (
              // Keyed, so that the button that submitted does not turn into this one under a second press.
              <Button
                key="changes"
                data-save
                loading={save.isPending}
                aria-disabled={busy || undefined}
                onClick={() => send(false)}
              >
                {t('marksSaveChanges')}
              </Button>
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
      <RollStudent
        student={student}
        href={classroomStudentHref(student.studentId)}
        nameId={nameId}
        onLeave={onLeave}
      />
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
          inputClassName="scroll-mb-32 text-right tabular"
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
