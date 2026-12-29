'use client';

import { IconCheck } from '@tabler/icons-react';
import { cn } from '@/lib/cn';
import { useWords } from '@/words/words';
import { MARKS } from './marks';
import type { Mark } from './types';

/**
 * One press marks a student. The chosen mark fills with its colour and shows a tick; the letters stay on every button,
 * so colour is never the only cue, and each button is named by the whole word.
 */
export function MarkButtons({
  student,
  selected,
  busy,
  onMark,
}: {
  /** The id of what names the student, which names the group. */
  student: string;
  selected: Mark;
  /** A change is on its way: the buttons stay where the keyboard is, and do nothing. */
  busy: boolean;
  onMark: (mark: Mark) => void;
}) {
  const t = useWords();
  return (
    <div role="group" aria-labelledby={student} className="flex flex-wrap gap-2">
      {MARKS.map(({ mark, word, short, chosen }) => {
        const name = t(word as 'attendanceMarkPresent');
        return (
          <button
            key={mark}
            type="button"
            aria-pressed={mark === selected}
            aria-disabled={busy || undefined}
            title={name}
            onClick={() => {
              if (!busy) onMark(mark);
            }}
            className={cn(
              // Kept clear of the bar of actions when the keyboard reaches it.
              'inline-flex min-h-11 min-w-14 scroll-mb-32 items-center justify-center gap-1 rounded-md border px-2 text-label font-medium transition-colors aria-disabled:cursor-not-allowed',
              mark === selected
                ? cn(chosen, 'text-on-primary')
                : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken',
            )}
          >
            {mark === selected ? <IconCheck size={16} aria-hidden="true" /> : null}
            <span aria-hidden="true">{t(short as 'attendanceMarkPresentShort')}</span>
            <span className="sr-only">{name}</span>
          </button>
        );
      })}
    </div>
  );
}
