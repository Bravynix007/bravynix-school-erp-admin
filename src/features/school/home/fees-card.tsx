'use client';

import { KpiTile } from '@/components/ui/kpi-tile';
import { formatMoney } from '@/lib/format/money';
import { useWords } from '@/words/words';
import type { FeesSnapshot } from './types';

/** The share collected as a whole number: never 0 once something is in, never 100 while something is owed. */
export function shownPercent(fees: FeesSnapshot): number | null {
  if (fees.collectedPercent === null) return null;
  const whole = Math.round(fees.collectedPercent);
  return Number(fees.collected) > 0 && Number(fees.pending) > 0 ? Math.min(99, Math.max(1, whole)) : whole;
}

/** What has come in and what is still owed in the current year. */
export function FeesCard({ fees }: { fees: FeesSnapshot }) {
  const t = useWords();
  const percent = shownPercent(fees);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <KpiTile
        label={t('homeFeesCollected')}
        value={formatMoney(fees.collected)}
        caption={
          <>
            {percent === null ? null : <span className="block">{t('feeTotalsPercent', { percent })}</span>}
            {t('feeTotalsOf', { total: formatMoney(fees.total) })}
          </>
        }
      />
      <KpiTile label={t('homeFeesDues')} value={formatMoney(fees.pending)} />
    </div>
  );
}
