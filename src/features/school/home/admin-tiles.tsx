'use client';

import { KpiTile } from '@/components/ui/kpi-tile';
import { formatCount } from '@/lib/format/count';
import { useWords } from '@/words/words';
import type { HomeCards } from './types';

/** The three figures of an Owner or an Admin, with this week's change in students when it was read. */
export function AdminTiles({ cards }: { cards: HomeCards }) {
  const t = useWords();
  const { tiles, studentTrend: trend, admissionsSplit: split } = cards;
  if (!tiles) return null;
  const change =
    trend && trend.length > 1 ? trend[trend.length - 1]!.students - trend[trend.length - 2]!.students : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <KpiTile
        label={t('homeTileStudents')}
        value={formatCount(tiles.totalStudents)}
        caption={
          trend && trend.length > 1 ? (
            <>
              {change !== 0 ? (
                <span className="block">
                  <span aria-hidden="true">
                    {change > 0
                      ? t('homeBadgeUp', { count: formatCount(change) })
                      : t('homeBadgeDown', { count: formatCount(-change) })}
                  </span>
                  <span className="sr-only">
                    {change > 0
                      ? t('homeStudentsMore', { count: change })
                      : t('homeStudentsFewer', { count: -change })}
                  </span>
                </span>
              ) : null}
              {t('homeStudentsTrendNote', {
                from: formatCount(trend[0]!.students),
                to: formatCount(trend[trend.length - 1]!.students),
              })}
            </>
          ) : undefined
        }
      />
      <KpiTile label={t('homeTileStaff')} value={formatCount(tiles.teachersAndStaff)} />
      <KpiTile
        label={t('homeTilePending')}
        value={formatCount(tiles.pendingAdmissions)}
        caption={
          split
            ? t('homeAdmissionsSplit', {
                newCount: split.newEnquiries,
                visited: split.visited,
                due: split.followUpsDue,
              })
            : undefined
        }
      />
    </div>
  );
}
