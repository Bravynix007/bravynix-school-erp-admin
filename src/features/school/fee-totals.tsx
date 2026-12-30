'use client';

import type { ReactNode } from 'react';
import { KpiTile } from '@/components/ui/kpi-tile';
import { formatMoney } from '@/lib/format/money';
import { useWords } from '@/words/words';

/**
 * The share collected as a whole number: never 0 once something is in, never 100 while something is owed. Null while
 * nothing is billed.
 */
export function shownPercent(collected: string, pending: string, percent: number | null): number | null {
  if (percent === null) return null;
  const whole = Math.round(percent);
  return Number(collected) > 0 && Number(pending) > 0 ? Math.min(99, Math.max(1, whole)) : whole;
}

/** What has come in of a set of fees and what is still owed, as two tiles. */
export function FeeTotals({
  collected,
  pending,
  total,
  percent,
  collectedLabel,
  pendingLabel,
  pendingNote,
}: {
  collected: string;
  pending: string;
  total: string;
  /** 0 to 100, as worked out; null while nothing is billed. */
  percent: number | null;
  collectedLabel: string;
  pendingLabel: string;
  /** Said under the pending amount, such as how many students owe it. */
  pendingNote?: ReactNode;
}) {
  const t = useWords();
  const shown = shownPercent(collected, pending, percent);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <KpiTile
        label={collectedLabel}
        value={formatMoney(collected)}
        caption={
          <>
            {shown === null ? null : (
              <span className="block">{t('feeTotalsPercent', { percent: shown })}</span>
            )}
            {t('feeTotalsOf', { total: formatMoney(total) })}
          </>
        }
      />
      <KpiTile label={pendingLabel} value={formatMoney(pending)} caption={pendingNote} />
    </div>
  );
}
