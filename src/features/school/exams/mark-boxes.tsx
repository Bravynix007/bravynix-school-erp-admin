'use client';

import { useId, type KeyboardEvent } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { TextField } from '@/components/ui/text-field';
import { useWords } from '@/words/words';
import { MARKS_SHAPE, type MarkEntry } from './marks';

/** The box for one mark, with what it is out of, and the Absent tick. */
export function MarkBoxes({
  entry,
  maxMarks,
  disabled,
  busy,
  error,
  describedBy,
  onChange,
  onKeyDown,
}: {
  entry: MarkEntry;
  maxMarks: number;
  /** The mark cannot be changed. */
  disabled: boolean;
  /** A save is on its way. */
  busy: boolean;
  error: string | undefined;
  /** The ID of what says whose mark it is, such as a student or a subject. */
  describedBy: string;
  onChange: (entry: MarkEntry) => void;
  /** For boxes that Enter goes down; in a form, Enter saves. */
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const t = useWords();
  const outOfId = useId();
  return (
    // The tick goes under the box where the two do not fit side by side, rather than break its word.
    <div className="flex flex-wrap items-start gap-x-4">
      <TextField
        data-mark
        label={t('marksFieldLabel')}
        hideLabel
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint={onKeyDown ? 'next' : undefined}
        className="w-44"
        inputClassName="scroll-mb-32 text-right tabular"
        aria-describedby={`${describedBy} ${outOfId}`}
        suffix={<span id={outOfId}>{t('marksOutOf', { max: maxMarks })}</span>}
        value={entry.marks}
        error={error}
        disabled={disabled || entry.isAbsent}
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
        aria-describedby={describedBy}
        checked={entry.isAbsent}
        disabled={disabled}
        aria-disabled={busy || undefined}
        // Absent has no marks, so what was typed goes with the tick.
        onChange={(event) => onChange({ marks: '', isAbsent: event.target.checked })}
      />
    </div>
  );
}
