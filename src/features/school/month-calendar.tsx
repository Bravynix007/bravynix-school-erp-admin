'use client';

import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { formatDay } from './home/format';

/** `YYYY-MM`, a month a calendar can show. */
export const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** `YYYY-MM` moved by whole months. */
export function addMonths(month: string, months: number): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year!, number! - 1 + months, 1)).toISOString().slice(0, 7);
}

/** The month shown, between the buttons for the one before and the one after. */
export function MonthStepper({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const t = useWords();
  const language = useLanguage();
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="secondary"
        aria-label={t('eventsPreviousMonth')}
        onClick={() => onChange(addMonths(month, -1))}
      >
        <IconChevronLeft size={20} aria-hidden="true" />
      </Button>
      <h2 aria-live="polite" className="min-w-0 grow text-center text-h3 font-semibold">
        {formatDay(`${month}-01`, language, { month: 'long', year: 'numeric' })}
      </h2>
      <Button
        variant="secondary"
        aria-label={t('eventsNextMonth')}
        onClick={() => onChange(addMonths(month, 1))}
      >
        <IconChevronRight size={20} aria-hidden="true" />
      </Button>
    </div>
  );
}

export interface CalendarCell {
  /** What a screen reader says for the day. */
  label: string;
  /** The border, fill and ink of the day. */
  className: string;
  /** The letters under the number, so that colour is never the only cue. */
  mark: string | null;
}

/** A Monday, to draw the names of the week from. */
const A_MONDAY = '2024-01-01';

/** A month as a grid of days, Monday first. Each day is a button. */
export function MonthGrid({
  month,
  cellOf,
  onDay,
}: {
  /** `YYYY-MM`. */
  month: string;
  cellOf: (day: string) => CalendarCell;
  onDay: (day: string) => void;
}) {
  const language = useLanguage();
  const [year, number] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year!, number!, 0)).getUTCDate();
  // The column of the 1st, 1 for a Monday.
  const first = ((new Date(Date.UTC(year!, number! - 1, 1)).getUTCDay() + 6) % 7) + 1;
  const days = Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
  return (
    <div>
      {/* Each day says its date, so the names of the week are for the eye. */}
      <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center text-caption text-ink-secondary">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index}>
            {formatDay(A_MONDAY.replace(/1$/, String(index + 1)), language, { weekday: 'narrow' })}
          </span>
        ))}
      </div>
      <ol className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          const cell = cellOf(day);
          return (
            <li key={day} style={index === 0 ? { gridColumnStart: first } : undefined} className="min-w-0">
              <button
                type="button"
                onClick={() => onDay(day)}
                className={cn(
                  'flex size-full min-h-12 flex-col items-center justify-center rounded-md border text-label font-semibold tabular hover:brightness-95',
                  cell.className,
                )}
              >
                <span aria-hidden="true">{index + 1}</span>
                {cell.mark ? (
                  <span aria-hidden="true" className="text-caption font-medium">
                    {cell.mark}
                  </span>
                ) : null}
                <span className="sr-only">{cell.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The colours of a calendar with their names. */
export function CalendarLegend({
  entries,
}: {
  entries: { key: string; label: string; className: string }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2">
      {entries.map((entry) => (
        <li key={entry.key} className="flex min-w-0 items-center gap-1.5 text-caption">
          <span aria-hidden="true" className={cn('size-3.5 shrink-0 rounded-sm border', entry.className)} />
          {entry.label}
        </li>
      ))}
    </ul>
  );
}
