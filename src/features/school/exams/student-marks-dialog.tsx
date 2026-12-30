'use client';

import { useId, useMemo, useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { InlineAlert } from '@/components/ui/inline-alert';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import type { FieldError } from '@/lib/api/envelope';
import { reveal } from '@/lib/dom/reveal';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import { MarkBoxes } from './mark-boxes';
import {
  isChanged,
  markField,
  markProblem,
  markRefusal,
  marksErrorMessage,
  refusal,
  underRows,
  type MarkEntry,
} from './marks';
import { sheetLook } from './sheet-status';
import { SHEET_STATUS, type ResultPaper, type ResultStudent } from './types';
import { useSaveStudentMarks, type MarkToSave } from './use-results';

/** What the student holds on a paper, as it would be typed. */
function heldOn(student: ResultStudent, paperId: string): MarkEntry {
  const mark = student.marks.find((one) => one.examPaperId === paperId);
  return { marks: mark?.obtainedMarks?.toString() ?? '', isAbsent: mark?.isAbsent ?? false };
}

/**
 * One student's marks on each paper of the exam, corrected together by an Owner or an Admin (EXM-18). A Locked paper is
 * verified and final, so it is shown and not edited. Only the marks changed are sent.
 */
export function StudentMarksDialog({
  examId,
  papers,
  student,
  onClose,
}: {
  examId: string;
  papers: ResultPaper[];
  student: ResultStudent;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const save = useSaveStudentMarks(examId, student.studentId);
  const [typed, setTyped] = useState<Record<string, MarkEntry>>({});
  const open = (paper: ResultPaper) => paper.sheetStatus !== SHEET_STATUS.locked;
  /** What is shown for a paper: what was typed, unless it has been locked since. */
  const entryOf = (paper: ResultPaper) =>
    (open(paper) ? typed[paper.id] : undefined) ?? heldOn(student, paper.id);
  const changed = papers.filter(
    (paper) => open(paper) && isChanged(entryOf(paper), heldOn(student, paper.id)),
  );
  const unsaved = useMemo(
    () =>
      underRows(
        t,
        save.error,
        /^marks\[(\d+)\]\./,
        (save.variables ?? []).map((sent) => ({
          field: markField(sent.examPaperId),
          maxMarks: sent.maxMarks,
        })),
      ),
    [t, save.error, save.variables],
  );
  const { body, ...form } = useSchoolForm<HTMLDivElement>(unsaved);
  const named =
    form.error instanceof ApiError
      ? form.error.fieldErrors.filter((one) => one.field.startsWith('mark.')).length
      : 0;
  // What names papers is summed up here and said under each.
  const message = named > 0 ? t('errorMarksCheck', { count: named }) : marksErrorMessage(t, form.error);

  const submit = () => {
    const lines: MarkToSave[] = [];
    const problems: FieldError[] = [];
    for (const paper of changed) {
      const { id: examPaperId, maxMarks } = paper;
      const { marks, isAbsent } = entryOf(paper);
      if (isAbsent) {
        lines.push({ examPaperId, maxMarks, isAbsent: true, obtainedMarks: null });
        continue;
      }
      // A mark held cannot be taken away here, only changed or made Absent.
      const code = marks ? markProblem(marks, maxMarks) : 'REQUIRED';
      if (code) problems.push(markRefusal(t, markField(examPaperId), code, maxMarks));
      else lines.push({ examPaperId, maxMarks, isAbsent: false, obtainedMarks: Number(marks) });
    }
    attempt(
      (settled) => {
        // Inside the guard: forgetting the last answer while a write runs would drop that write's.
        if (form.accept(problems.length > 0 ? refusal('VALIDATION_FAILED', problems) : null)) {
          save.mutate(lines, settled);
        } else {
          settled.onError();
        }
      },
      () => {
        onClose();
        toast(t('marksSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={t('studentMarksTitle')}
      description={fullName(student)}
      submitLabel={t('studentMarksSave')}
      dismissLabel={t('cancel')}
      submitDisabled={changed.length === 0}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col divide-y divide-line">
        {papers.map((paper) => (
          <Paper
            key={paper.id}
            paper={paper}
            entry={entryOf(paper)}
            busy={save.isPending}
            error={form.errorOf(markField(paper.id))}
            onChange={(entry) => {
              form.edit(markField(paper.id));
              setTyped({ ...typed, [paper.id]: entry });
            }}
          />
        ))}
      </div>
      {form.error ? (
        form.error === unsaved ? (
          <WriteFailed error={unsaved} message={message} />
        ) : (
          // Found before anything was sent: there is no code to quote.
          <div ref={reveal}>
            <InlineAlert tone="error">{message}</InlineAlert>
          </div>
        )
      ) : null}
    </FormDialog>
  );
}

function Paper({
  paper,
  entry,
  busy,
  error,
  onChange,
}: {
  paper: ResultPaper;
  entry: MarkEntry;
  busy: boolean;
  error: string | undefined;
  onChange: (entry: MarkEntry) => void;
}) {
  const t = useWords();
  const nameId = useId();
  const noteId = useId();
  const locked = paper.sheetStatus === SHEET_STATUS.locked;
  const look = sheetLook(paper.sheetStatus);
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <span id={nameId} className="min-w-0 font-medium wrap-anywhere">
          {paper.subject.name}
        </span>
        <StatusChip tone={look.tone} label={t(look.word as 'errorGeneric')} />
      </div>
      {locked ? (
        <p id={noteId} className="text-caption text-ink-secondary">
          {t('studentMarksLockedNote')}
        </p>
      ) : null}
      <MarkBoxes
        entry={entry}
        maxMarks={paper.maxMarks}
        disabled={locked}
        busy={busy}
        error={error}
        describedBy={locked ? `${nameId} ${noteId}` : nameId}
        onChange={onChange}
      />
    </div>
  );
}
