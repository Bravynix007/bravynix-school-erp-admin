import type { StatusTone } from '@/components/ui/status-chip';
import type { WordKey } from '@/words/words';
import type { DayStatus } from './types';

/**
 * How each status of a day is worded, lettered and coloured, in the order of the legends. `dot` is the mark of the
 * parent's Home strip; `fill` is the colour of a day of the calendar, as the app has it.
 */
export const DAY_STATUSES: Record<
  DayStatus,
  { word: WordKey; short: WordKey | null; tone: StatusTone; dot: string; fill: string }
> = {
  present: {
    word: 'attendanceMarkPresent',
    short: 'attendanceMarkPresentShort',
    tone: 'success',
    dot: 'bg-success',
    fill: 'border-success bg-success text-on-primary',
  },
  // A ring, so that absent and present are told apart by more than their colour.
  absent: {
    word: 'attendanceMarkAbsent',
    short: 'attendanceMarkAbsentShort',
    tone: 'error',
    dot: 'border-[3px] border-error',
    fill: 'border-error bg-error text-on-primary',
  },
  late: {
    word: 'attendanceMarkLate',
    short: 'attendanceMarkLateShort',
    tone: 'warning',
    dot: 'bg-warning',
    fill: 'border-warning bg-warning text-on-primary',
  },
  half_day: {
    word: 'attendanceCalendarPartial',
    short: 'attendanceMarkHalfDayShort',
    tone: 'warning',
    dot: 'bg-warning',
    fill: 'border-half-day bg-half-day text-on-primary',
  },
  leave: {
    word: 'attendanceMarkLeave',
    short: 'attendanceMarkLeaveShort',
    tone: 'info',
    dot: 'bg-info',
    fill: 'border-info bg-info text-on-primary',
  },
  holiday: {
    word: 'attendanceHolidayUntitled',
    short: 'attendanceCalendarHolidayShort',
    tone: 'neutral',
    dot: 'bg-neutral',
    fill: 'border-holiday bg-holiday text-ink',
  },
  not_marked: {
    word: 'attendanceCalendarNotMarked',
    short: null,
    tone: 'neutral',
    dot: '',
    fill: 'border-line bg-surface text-ink',
  },
  not_enrolled: {
    word: 'attendanceCalendarNotEnrolled',
    short: null,
    tone: 'neutral',
    dot: '',
    fill: 'border-line bg-surface text-ink-tertiary',
  },
};

/** A status this version does not know is shown as not marked. */
export const knownStatus = (status: DayStatus): DayStatus => (status in DAY_STATUSES ? status : 'not_marked');
