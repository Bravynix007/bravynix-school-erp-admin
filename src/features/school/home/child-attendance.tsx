'use client';

import { StatusChip } from '@/components/ui/status-chip';
import { cn } from '@/lib/cn';
import { useWords } from '@/words/words';
import { DAY_STATUSES as STATUSES } from '../attendance/day-statuses';
import type { DayStatus } from '../attendance/types';
import { figure } from './format';
import { HomeSection } from './home-section';
import type { ChildAttendance } from './types';

/** A child's day, the month so far and the last days marked. */
export function ChildAttendanceCard({
  attendance,
  childName,
}: {
  attendance: ChildAttendance;
  childName: string;
}) {
  const t = useWords();
  const today = STATUSES[attendance.todayStatus] ? attendance.todayStatus : 'not_marked';
  const word = (status: DayStatus) => t(STATUSES[status].word as 'attendanceMarkPresent');
  const days = attendance.recentDays.filter((day) => STATUSES[day.status]);
  const counts = (Object.keys(STATUSES) as DayStatus[])
    .map((status) => ({ status, count: days.filter((day) => day.status === status).length }))
    .filter(({ count }) => count > 0);
  return (
    <HomeSection title={t('homeAttendanceTitle')}>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h3 className="min-w-0 text-body font-semibold break-words">
            {t('homeChildToday', { name: childName })}
          </h3>
          <StatusChip
            tone={STATUSES[today].tone}
            label={
              today === 'not_marked' || today === 'not_enrolled'
                ? t('homeNotMarkedYet')
                : t('homeStatusToday', { status: word(today) })
            }
          />
        </div>
        {attendance.holidayTitle ? <p className="mt-1 text-body">{attendance.holidayTitle}</p> : null}
        <p className="mt-2 text-h2 font-semibold tabular">
          {attendance.monthPercentage === null
            ? t('homeAttendanceMonthNone')
            : t('homeAttendanceMonth', { percentage: figure(attendance.monthPercentage) })}
        </p>
        {days.length > 0 ? (
          <>
            <p className="mt-3 text-caption text-ink-secondary">
              {t('homeLastDays', { count: days.length })}
            </p>
            {/* The legend below says the same in words. */}
            <div aria-hidden="true" className="mt-2 flex flex-wrap gap-1">
              {days.map((day) => (
                <span key={day.date} className={cn('size-3.5 rounded-full', STATUSES[day.status].dot)} />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {counts.map(({ status, count }) => (
                <li key={status} className="flex items-center gap-1.5 text-caption">
                  <span aria-hidden="true" className={cn('size-3.5 rounded-full', STATUSES[status].dot)} />
                  {t('homeStripPart', { count, status: word(status) })}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </HomeSection>
  );
}
