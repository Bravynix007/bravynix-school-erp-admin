'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiTile } from '@/components/ui/kpi-tile';
import { ApiError } from '@/lib/api/api-error';
import { formatSchoolDate, todayIst } from '@/lib/format/date';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { CalendarLegend, isMonth, MonthGrid, MonthStepper, type CalendarCell } from '../month-calendar';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { CALENDAR_ERRORS } from './calendar-errors';
import { DayDialog } from './day-dialog';
import { DAY_STATUSES, knownStatus } from './day-statuses';
import type { CalendarDay, DayStatus, StudentMonth } from './types';
import { useStudentMonth } from './use-attendance';

/** ATT-07 and ATT-08: one student's attendance, a month at a time, and each of its days. */
export function StudentCalendar({ studentId, institutionId }: { studentId: string; institutionId: string }) {
  const [month, setMonth] = useUrlState('month', todayIst().slice(0, 7), isMonth);
  const [openDay, setOpenDay] = useState<string>();
  return (
    <>
      <MonthStepper month={month} onChange={setMonth} />
      <Month studentId={studentId} month={month} onDay={setOpenDay} />
      {openDay ? (
        <DayDialog
          studentId={studentId}
          institutionId={institutionId}
          date={openDay}
          onClose={() => setOpenDay(undefined)}
        />
      ) : null}
    </>
  );
}

function Month({
  studentId,
  month,
  onDay,
}: {
  studentId: string;
  month: string;
  onDay: (day: string) => void;
}) {
  const t = useWords();
  const query = useStudentMonth(studentId, month);
  // One the person may no longer see is not shown from what was read before.
  const refused = query.error instanceof ApiError && query.error.code in CALENDAR_ERRORS;
  if (!query.data || refused) {
    if (!query.isError) return <CardsSkeleton />;
    // A month no academic year holds has nothing to try again.
    return query.error instanceof ApiError && query.error.code === 'OUTSIDE_ACADEMIC_YEAR' ? (
      <EmptyState title={t('errorAttendanceCalendarOutsideYear')} />
    ) : (
      <ReadFailed error={query.error} words={CALENDAR_ERRORS} onRetry={() => void query.refetch()} />
    );
  }
  return (
    <>
      {query.isError ? <RefreshFailed /> : null}
      <Days data={query.data} month={month} onDay={onDay} />
    </>
  );
}

/** The days of each status in the month, as the server counted them. A day not on the roll is not counted. */
function counts(summary: StudentMonth['summary']): [DayStatus, number][] {
  return [
    ['present', summary.presentDays],
    ['absent', summary.absentDays],
    ['late', summary.lateDays],
    ['half_day', summary.halfDays],
    ['leave', summary.leaveDays],
    ['holiday', summary.holidays],
    ['not_marked', summary.notMarkedDays],
  ];
}

function Days({ data, month, onDay }: { data: StudentMonth; month: string; onDay: (day: string) => void }) {
  const t = useWords();
  const word = (status: DayStatus) => t(DAY_STATUSES[status].word as 'attendanceMarkPresent');
  const byDate = new Map(data.days.map((day) => [day.date, day]));
  // With the server's two decimals, as the app's calendar shows it.
  const rate = (percentage: number | null) =>
    percentage === null
      ? t('attendanceCalendarNoRate')
      : t('attendanceCalendarRate', { percent: String(percentage) });

  const cellOf = (date: string): CalendarCell => {
    const day: CalendarDay = byDate.get(date) ?? {
      date,
      dayStatus: 'not_marked',
      isWeekend: false,
      holidayTitle: null,
    };
    const status = knownStatus(day.dayStatus);
    const { short, fill } = DAY_STATUSES[status];
    // A weekly off with no mark is not a day somebody missed marking.
    const off = day.isWeekend && status === 'not_marked';
    const spoken =
      status === 'holiday' && day.holidayTitle
        ? t('attendanceHoliday', { title: day.holidayTitle })
        : off
          ? t('attendanceCalendarWeeklyOff')
          : word(status);
    return {
      label: t('attendanceCalendarDay', { date: formatSchoolDate(date), status: spoken }),
      className: off ? DAY_STATUSES.not_enrolled.fill : fill,
      mark: short ? t(short as 'attendanceMarkPresentShort') : null,
    };
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <KpiTile label={t('attendanceCalendarMonthRate')} value={rate(data.summary.attendancePercentage)} />
        <KpiTile label={t('attendanceCalendarYearRate')} value={rate(data.yearToDate.attendancePercentage)} />
      </div>
      <MonthGrid month={month} cellOf={cellOf} onDay={onDay} />
      <CalendarLegend
        entries={counts(data.summary).map(([status, days]) => ({
          key: status,
          label: t('attendanceCalendarLegend', { status: word(status), days }),
          className: DAY_STATUSES[status].fill,
        }))}
      />
    </>
  );
}
