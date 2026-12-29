'use client';

import { useId } from 'react';
import { StatusChip } from '@/components/ui/status-chip';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { formatDay } from './format';
import type { WeekAttendance } from './types';

/** Who was present across the Institution in the last seven days, against the seven before. */
export function WeekAttendanceCard({ attendance }: { attendance: WeekAttendance }) {
  const t = useWords();
  const language = useLanguage();
  const titleId = useId();
  const { days, weekPercentage: week, previousWeekPercentage: previous } = attendance;
  return (
    <section aria-labelledby={titleId} className="rounded-xl border border-line bg-surface p-5">
      <h2 id={titleId} className="text-h3 font-semibold">
        {t('homeWeekAttendanceTitle')}
      </h2>
      {week === null ? (
        <p className="mt-2 text-body text-ink-secondary">{t('homeAttendanceNone')}</p>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="text-display font-semibold tabular">
            {t('homeAttendancePercent', { percent: Math.round(week) })}
          </p>
          {previous !== null ? <Change points={Math.round(week - previous)} /> : null}
        </div>
      )}
      <ul className="mt-4 flex items-end gap-2">
        {days.map((day) => {
          const percent = day.percentage === null ? null : Math.round(day.percentage);
          const full = formatDay(day.date, language, { weekday: 'long' });
          return (
            <li key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="sr-only">
                {percent === null
                  ? t('homeAttendanceDayNoneSpoken', { day: full })
                  : t('homeAttendanceDaySpoken', { day: full, percent })}
              </span>
              <span aria-hidden="true" className="text-overline text-ink-secondary tabular">
                {percent === null ? '–' : percent}
              </span>
              <span aria-hidden="true" className="flex h-24 w-full items-end rounded-sm bg-sunken">
                {percent === null ? null : (
                  <span
                    className="w-full rounded-sm bg-primary forced-colors:bg-[Highlight]"
                    style={{ height: `${percent}%` }}
                  />
                )}
              </span>
              <span aria-hidden="true" className="max-w-full truncate text-overline text-ink-secondary">
                {formatDay(day.date, language, { weekday: 'narrow' })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The change in points; the triangle reads badly aloud, so words say it. */
function Change({ points }: { points: number }) {
  const t = useWords();
  if (points === 0) return <StatusChip tone="neutral" label={t('homeAttendanceSame')} />;
  const count = Math.abs(points);
  return (
    <span>
      <span aria-hidden="true">
        <StatusChip
          tone={points > 0 ? 'success' : 'error'}
          label={t(points > 0 ? 'homeAttendanceUp' : 'homeAttendanceDown', { points: count })}
          className="h-auto whitespace-normal"
        />
      </span>
      <span className="sr-only">
        {t(points > 0 ? 'homeAttendanceUpSpoken' : 'homeAttendanceDownSpoken', { points: count })}
      </span>
    </span>
  );
}
