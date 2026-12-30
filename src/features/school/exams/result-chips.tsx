'use client';

import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';

/** The grade of a result and whether it passed, each when the result says. */
export function ResultChips({ gradeName, isPassed }: { gradeName: string | null; isPassed: boolean | null }) {
  const t = useWords();
  return (
    <>
      {gradeName ? <StatusChip tone="neutral" wrap label={t('resultsGrade', { grade: gradeName })} /> : null}
      {isPassed === null ? null : (
        <StatusChip
          tone={isPassed ? 'success' : 'error'}
          label={t(isPassed ? 'resultsPassed' : 'resultsFailed')}
        />
      )}
    </>
  );
}
