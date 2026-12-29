'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import { addDays, todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';

/** A class to choose from, with its sections. */
export interface DayClass {
  id: string;
  name: string;
  sections: { id: string; name: string }[];
}

/** What the page says in its own words of the section and day chosen. */
export interface SectionDayWords {
  date: string;
  /** The section the address names is not listed. */
  notFound: string;
  future: string;
  outsideYear: string;
  /** While no section is chosen. */
  pickTitle: string;
  pickMessage: string;
}

/** The one there is, so that a school with one class and one section has nothing to choose. */
function only<T>(list: T[]): T | undefined {
  return list.length === 1 ? list[0] : undefined;
}

/** The first day that can be chosen: a year back, as far as the app's calendar goes. */
function yearBefore(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year! - 1, month! - 1, date!)).toISOString().slice(0, 10);
}

/** Whether the text is a day of the calendar, `YYYY-MM-DD`. */
function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

/**
 * The class, section and day of a register or a diary, kept in the address, over what `children` draws of them. It
 * reads the address, so it sits inside a `Suspense`.
 */
export function SectionDay({
  classes,
  words,
  busy = false,
  children,
}: {
  classes: DayClass[];
  words: SectionDayWords;
  /** While a change is on its way no other choice is taken: its answer belongs to what is on screen. */
  busy?: boolean;
  children: (sectionId: string, day: string, showDay: (day: string) => void) => ReactNode;
}) {
  const t = useWords();
  const today = todayIst();
  // A link to correct a day of an earlier year names one the date field would not otherwise reach.
  const named = useSearchParams().get('date');
  const [first] = useState(() => {
    const floor = yearBefore(today);
    return named && isDay(named) && named < floor ? named : floor;
  });
  const [day, setDay] = useUrlState(
    'date',
    today,
    (value) => isDay(value) && value >= first && value <= today,
  );
  // The date field keeps its own text, so one shown from outside it starts the field again.
  const [shown, setShown] = useState(0);
  const showDay = (next: string) => {
    if (next === day) return;
    setDay(next);
    setShown((times) => times + 1);
  };
  const [sectionId, setSectionId] = useUrlState('section', '');
  const [picked, setPicked] = useState('');
  const holding = classes.find((one) => one.sections.some((section) => section.id === sectionId));
  // The section chosen is no longer listed: it was closed, or a link names one of an earlier year. Nothing is put in
  // its place by itself.
  const missing = sectionId !== '' && !holding;
  const schoolClass =
    classes.find((one) => one.id === picked) ?? holding ?? (missing ? undefined : only(classes));
  const section = missing
    ? undefined
    : (schoolClass?.sections.find((one) => one.id === sectionId) ?? only(schoolClass?.sections ?? []));
  // What had the keyboard goes with its section.
  const [page, rescue] = useFocusIfLost<HTMLDivElement>();
  const listed = useRef(false);
  useEffect(() => {
    if (missing && listed.current) rescue();
    listed.current = !missing;
  }, [missing, rescue]);
  const dayError =
    day === '' ? t('chooseDate') : day > today ? words.future : day < first ? words.outsideYear : undefined;

  return (
    <div ref={page} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {missing ? <InlineAlert tone="error">{words.notFound}</InlineAlert> : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        <Select
          label={t('studentClass')}
          placeholder={t('classChooseOne')}
          value={schoolClass?.id ?? ''}
          disabled={busy}
          onChange={(event) => {
            const chosen = classes.find((one) => one.id === event.target.value);
            setPicked(event.target.value);
            // A class with one section has nothing more to choose; the address names it, to come back to.
            setSectionId(only(chosen?.sections ?? [])?.id ?? '');
          }}
          options={classes.map((one) => ({ value: one.id, label: one.name }))}
        />
        <Select
          label={t('studentSection')}
          placeholder={t('sectionChooseOne')}
          value={section?.id ?? ''}
          disabled={busy || !schoolClass}
          onChange={(event) => setSectionId(event.target.value)}
          options={(schoolClass?.sections ?? []).map((one) => ({ value: one.id, label: one.name }))}
        />
        <DateField
          key={shown}
          label={words.date}
          value={day}
          min={first}
          max={today}
          disabled={busy}
          error={dayError}
          onChange={(event) => setDay(event.target.value)}
        />
      </div>
      {!section ? (
        <EmptyState title={words.pickTitle} description={words.pickMessage} />
      ) : dayError ? null : (
        children(section.id, day, showDay)
      )}
    </div>
  );
}
