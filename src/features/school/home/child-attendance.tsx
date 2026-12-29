'use client';

import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { cn } from '@/lib/cn';
import { useWords, type WordKey } from '@/words/words';
import { figure } from './format';
import { HomeSection } from './home-section';
import type { ChildAttendance, DayStatus } from './types';

/** How each status of a day is worded and coloured, in the order of the legend. */
const STATUSES: Record<DayStatus, { word: WordKey; tone: StatusTone; dot: string }> = {
  present: { word: 'attendanceMarkPresent', tone: 'success', dot: 'bg-success' },
  // A ring, so that absent and present are told apart by more than their colour.
  absent: { word: 'attendanceMarkAbsent', tone: 'error', dot: 'border-[3px] border-error' },
  late: { word: 'attendanceMarkLate', tone: 'warning', dot: 'bg-warning' },
  half_day: { word: 'attendanceCalendarPartial', tone: 'warning', dot: 'bg-warning' },
  leave: { word: 'attendanceMarkLeave', tone: 'info', dot: 'bg-info' },
  holiday: { word: 'attendanceHolidayUntitled', tone: 'neutral', dot: 'bg-neutral' },
  not_marked: { word: 'attendanceCalendarNotMarked', tone: 'neutral', dot: '' },
  not_enrolled: { word: 'attendanceCalendarNotEnrolled', tone: 'neutral', dot: '' },
};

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
