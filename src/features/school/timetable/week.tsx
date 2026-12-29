'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useId, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/cn';
import { todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { formatDay } from '../home/format';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { WEEK_ERRORS } from './errors';
import type { TimetableEntry } from './types';

/** The days a school teaches: 1 Monday to 6 Saturday. */
export const SCHOOL_DAYS = [1, 2, 3, 4, 5, 6];

/** The name of a school day in the page's language. 1 January 2024 was a Monday, so the day number is the date. */
export function useDayName() {
  const language = useLanguage();
  return (day: number) => formatDay(`2024-01-0${day}`, language, { weekday: 'long' });
}

/** The day of the week in India, 1 for a Monday and 7 for a Sunday. */
const weekdayToday = () => new Date(`${todayIst()}T00:00:00Z`).getUTCDay() || 7;

/** What the person who arranges a week can do with its entries. */
export interface Arrange {
  onEdit: (entry: TimetableEntry) => void;
  onDelete: (entry: TimetableEntry) => void;
}

/**
 * A week of lessons as a grid of days, over what the read of it says while it has nothing to show. A teacher's own
 * week says which section each lesson is in; a section's week says who teaches it.
 */
export function Week({
  query,
  ownWeek = false,
  arrange,
  add,
}: {
  query: UseQueryResult<TimetableEntry[]>;
  ownWeek?: boolean;
  arrange?: Arrange;
  /** The way to add an entry, for the person who arranges the week. */
  add?: ReactNode;
}) {
  const t = useWords();
  // Try again goes once the week is read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  // A week the person may no longer see is not shown from what was read before.
  const refused = query.error instanceof ApiError && query.error.code in WEEK_ERRORS;
  const read = refused ? undefined : query.data;

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {!read ? (
        query.isError ? (
          <ReadFailed
            error={query.error}
            words={WEEK_ERRORS}
            onRetry={() => void query.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {query.isError ? <RefreshFailed /> : null}
          {read.length === 0 ? (
            <EmptyState
              title={t('timetableEmptyTitle')}
              description={t('timetableEmptyMessage')}
              action={add}
            />
          ) : (
            <>
              {add}
              <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
                {SCHOOL_DAYS.map((day) => (
                  <Day
                    key={day}
                    day={day}
                    entries={read.filter((entry) => entry.dayOfWeek === day)}
                    ownWeek={ownWeek}
                    arrange={arrange}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Day({
  day,
  entries,
  ownWeek,
  arrange,
}: {
  day: number;
  entries: TimetableEntry[];
  ownWeek: boolean;
  arrange?: Arrange;
}) {
  const t = useWords();
  const dayName = useDayName();
  const id = useId();
  const today = weekdayToday() === day;
  return (
    <section
      aria-labelledby={id}
      aria-current={today ? 'date' : undefined}
      className={cn(
        'min-w-0 rounded-xl border bg-surface p-4',
        today ? 'border-2 border-primary' : 'border-line',
      )}
    >
      <h2 id={id} className="text-h3 font-semibold break-words">
        {dayName(day)}
      </h2>
      <p className="text-caption text-ink-secondary">
        {t('timetableDayCount', { count: entries.filter((entry) => !entry.isBreak).length })}
      </p>
      {entries.length === 0 ? (
        <p className="mt-3 text-body text-ink-secondary">{t('timetableDayEmpty')}</p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-line-subtle">
          {entries.map((entry) => (
            <li key={entry.id} className="min-w-0 py-3 last:pb-0">
              <Entry entry={entry} day={dayName(day)} ownWeek={ownWeek} arrange={arrange} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Entry({
  entry,
  day,
  ownWeek,
  arrange,
}: {
  entry: TimetableEntry;
  day: string;
  ownWeek: boolean;
  arrange?: Arrange;
}) {
  const t = useWords();
  const { timeSlot } = entry;
  const period = t('timeSlotName', { number: timeSlot.periodNo });
  const who = ownWeek
    ? [entry.className, entry.sectionName].filter(Boolean).join(' - ')
    : entry.teacher?.displayName;
  // Each button says which entry it is of.
  const named = (action: string) => `${action}: ${day}, ${period}`;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold wrap-anywhere">
          {entry.isBreak ? (timeSlot.label ?? t('timetableBreak')) : entry.subject?.name}
        </h3>
        {entry.isBreak ? <StatusChip tone="neutral" label={t('timetableBreak')} /> : null}
      </div>
      <p className="text-caption text-ink-secondary tabular">
        {`${period} · ${t('timeSlotTimes', { start: timeSlot.startTime, end: timeSlot.endTime })}`}
      </p>
      {who ? <p className="text-body wrap-anywhere">{who}</p> : null}
      {arrange ? (
        <div className="mt-1 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label={named(t('timetableEntryEdit'))}
            onClick={() => arrange.onEdit(entry)}
          >
            {t('timetableEntryEdit')}
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            aria-label={named(t('timetableEntryDelete'))}
            onClick={() => arrange.onDelete(entry)}
          >
            {t('timetableEntryDelete')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
