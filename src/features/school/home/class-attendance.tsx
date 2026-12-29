'use client';

import { LinkButton } from '@/components/ui/link-button';
import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';
import { HomeSection } from './home-section';
import type { ClassAttendance } from './types';

/** How the section a teacher leads stands today. */
export function ClassAttendanceCard({ attendance }: { attendance: ClassAttendance }) {
  const t = useWords();
  const { section, isHoliday, holidayTitle, rosterCount: total, presentCount: present } = attendance;
  // Late, half day and leave are not counted present, so the rest is "not present", not "absent".
  const rest = Math.max(0, total - present);
  return (
    <HomeSection title={t('homeMyClass')}>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            {/* A section's name can be long with nowhere to break it. */}
            <p className="text-caption wrap-anywhere text-ink-secondary">
              {t('homeClassOverline', { section: `${section.className} ${section.name}`, count: total })}
            </p>
            <h3 className="text-body font-semibold">{t('homeClassAttendanceToday')}</h3>
          </div>
          {isHoliday ? null : (
            <StatusChip
              tone={attendance.isSubmitted ? 'success' : 'warning'}
              label={t(attendance.isSubmitted ? 'homeAttendanceSubmitted' : 'homeAttendanceNotSubmitted')}
            />
          )}
        </div>
        {isHoliday ? (
          <p className="mt-2 text-body wrap-anywhere">
            {t('homeAttendanceHoliday', { title: holidayTitle ?? '' })}
          </p>
        ) : attendance.isSubmitted ? (
          <>
            <p className="mt-2 text-display font-semibold tabular">
              <span aria-hidden="true">
                {present}
                <span className="text-h2 text-ink-secondary">/{total}</span>
              </span>
              <span className="sr-only">{t('homePresentTodaySpoken', { present, total })}</span>
            </p>
            <p className="text-caption text-ink-secondary">{t('homePresentRest', { present, rest })}</p>
          </>
        ) : (
          // Until the register is in, the roll counts everyone present: nothing has been counted yet.
          <p className="mt-2 text-body">{t('homeRegisterNotTaken')}</p>
        )}
        {attendance.canMark ? (
          <LinkButton href="/school/attendance" className="mt-3">
            {t('homeAttendanceMark')}
          </LinkButton>
        ) : null}
      </div>
    </HomeSection>
  );
}
