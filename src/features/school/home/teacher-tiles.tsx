'use client';

import { KpiTile } from '@/components/ui/kpi-tile';
import { useWords } from '@/words/words';
import type { HomeLesson } from './types';

/** A teacher's periods today and the diary entries still owed for them. A figure that was not read is left out. */
export function TeacherTiles({
  lessons,
  diaryDue,
}: {
  lessons?: HomeLesson[] | null;
  diaryDue?: number | null;
}) {
  const t = useWords();
  // Only a teacher has a diary count; a parent's timetable is no tile.
  if (diaryDue === undefined || (!lessons && diaryDue === null)) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {lessons ? (
        <KpiTile
          label={t('homeTilePeriods')}
          value={String(lessons.filter((l) => !l.isBreak).length)}
          href="/school/timetable"
        />
      ) : null}
      {diaryDue === null ? null : (
        <KpiTile label={t('homeTileDiaryDue')} value={String(diaryDue)} href="/school/diary" />
      )}
    </div>
  );
}
