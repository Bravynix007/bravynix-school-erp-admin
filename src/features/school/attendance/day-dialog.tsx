'use client';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { KeyValueList } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusChip } from '@/components/ui/status-chip';
import { formatInstant, formatSchoolDate } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { given } from '../details';
import { ReadFailed } from '../read-failed';
import { registerHref } from './attendance-href';
import { CALENDAR_ERRORS } from './calendar-errors';
import { DAY_STATUSES, knownStatus } from './day-statuses';
import type { StudentDay } from './types';
import { useStudentDay } from './use-attendance';

/**
 * ATT-08: how a day of a student was marked, and by whom, with the way to the register of a day that has one.
 */
export function DayDialog({
  studentId,
  institutionId,
  date,
  onClose,
}: {
  studentId: string;
  institutionId: string;
  /** `YYYY-MM-DD`. */
  date: string;
  onClose: () => void;
}) {
  const t = useWords();
  const query = useStudentDay(studentId, date);
  // Try again goes with the failure it retries.
  const [body, rescue] = useFocusIfLost<HTMLDivElement>();
  const day = query.data;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('attendanceDayTitle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('webClose')}
          </Button>
          {day?.markedBy && day.section ? (
            <LinkButton href={registerHref(institutionId, day.section.id, day.date)}>
              {t('attendanceDayCorrect')}
            </LinkButton>
          ) : null}
        </>
      }
    >
      <div ref={body} tabIndex={-1} className="rounded-md">
        {day ? (
          <DayFacts day={day} />
        ) : query.isError ? (
          <ReadFailed
            error={query.error}
            words={CALENDAR_ERRORS}
            onRetry={() => void query.refetch().then(rescue)}
          />
        ) : (
          <div role="status" aria-busy="true">
            <span className="sr-only">{t('loading')}</span>
            <Skeleton className="h-24 w-full" />
          </div>
        )}
      </div>
    </Dialog>
  );
}

function DayFacts({ day }: { day: StudentDay }) {
  const t = useWords();
  const status = knownStatus(day.dayStatus);
  const { word, tone } = DAY_STATUSES[status];
  const where = [day.section?.className, day.section?.name].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {status === 'holiday' && day.holidayTitle ? (
          <StatusChip tone="warning" label={t('attendanceHoliday', { title: day.holidayTitle })} wrap />
        ) : (
          <StatusChip tone={status === 'holiday' ? 'warning' : tone} label={t(word as 'retry')} wrap />
        )}
        {day.isWeekend ? <StatusChip tone="neutral" label={t('attendanceCalendarWeeklyOff')} wrap /> : null}
      </div>
      <KeyValueList
        items={given([
          [t('attendanceDate'), formatSchoolDate(day.date)],
          [t('attendanceDaySection'), where],
          [t('attendanceDayMarkedBy'), day.markedBy?.displayName],
          [t('attendanceDayMarkedAt'), day.markedBy && day.markedAt && formatInstant(day.markedAt)],
          [
            t('attendanceDayCorrectedAt'),
            day.markedBy && day.lastCorrectedAt && formatInstant(day.lastCorrectedAt),
          ],
        ])}
      />
      {day.markedBy || status === 'holiday' || status === 'not_enrolled' ? null : (
        <p className="text-body">{t('attendanceDayNoRegister')}</p>
      )}
    </div>
  );
}
