'use client';

import { cn } from '@/lib/cn';
import { useWords } from '@/words/words';
import { classSection, minuteOf, schoolMinute } from './format';
import { HomeSection } from './home-section';
import type { HomeLesson } from './types';

type Standing = 'past' | 'now' | 'next' | 'later';

/** Where each period stands at `minute`: the one running is now, the first still to begin is next. */
export function standingsAt(lessons: readonly HomeLesson[], minute: number): Standing[] {
  let nextTaken = false;
  return lessons.map((lesson) => {
    if (minute >= minuteOf(lesson.endTime)) return 'past';
    if (minute >= minuteOf(lesson.startTime)) return 'now';
    if (nextTaken) return 'later';
    nextTaken = true;
    return 'next';
  });
}

/** Today's periods of a teacher, or of a parent's child, with the one that is on now. */
export function TimetableCard({ lessons, now }: { lessons: HomeLesson[]; now: Date }) {
  const t = useWords();
  const standings = standingsAt(lessons, schoolMinute(now));
  return (
    <HomeSection title={t('homeTimetableToday')} empty={t('homeTimetableNone')}>
      {lessons.map((lesson, index) => {
        const standing = standings[index];
        const title = lesson.isBreak
          ? (lesson.label ?? t('homeBreak'))
          : (lesson.subject?.name ?? lesson.label ?? t('homePeriod', { number: lesson.periodNo }));
        const who = lesson.isBreak
          ? t('homeBreakMinutes', { minutes: minuteOf(lesson.endTime) - minuteOf(lesson.startTime) })
          : [lesson.teacher?.displayName, classSection(lesson.className, lesson.sectionName)]
              .filter(Boolean)
              .join(' · ');
        return (
          <div
            key={lesson.periodNo}
            aria-current={standing === 'now' ? 'time' : undefined}
            className={cn(
              'flex flex-wrap items-start gap-x-4 gap-y-1',
              standing === 'now' && 'rounded-md bg-primary-tint p-2',
            )}
          >
            <p className="w-28 shrink-0 text-caption text-ink-secondary tabular">
              {t('homeLessonTimes', { start: lesson.startTime, end: lesson.endTime })}
            </p>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-body break-words',
                  standing === 'past' ? 'text-ink-secondary' : 'font-semibold',
                )}
              >
                {title}
              </p>
              {who ? <p className="text-caption break-words text-ink-secondary">{who}</p> : null}
            </div>
            {standing === 'now' || standing === 'next' ? (
              <span className="text-label font-medium text-primary">
                {t(standing === 'now' ? 'homeLessonNow' : 'homeLessonNext')}
              </span>
            ) : null}
          </div>
        );
      })}
    </HomeSection>
  );
}
