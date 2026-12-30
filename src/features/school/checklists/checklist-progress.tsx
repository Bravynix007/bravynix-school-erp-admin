'use client';

import { ProgressBar } from '@/components/ui/progress';
import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';
import { isCompleted, type ChecklistCard } from './types';

/** How far a checklist is: a bar, its state in words and the count of points ticked. */
export function ChecklistProgress({ checklist }: { checklist: ChecklistCard }) {
  const t = useWords();
  const { done, total, percent } = checklist.progress;
  const count = t('checklistProgress', { done, total });
  const completed = isCompleted(checklist);
  return (
    <div className="flex flex-col gap-2">
      <ProgressBar
        value={percent}
        label={t('checklistProgressLabel', { title: checklist.title, done, total })}
        valueText={count}
      />
      <p className="flex flex-wrap items-center gap-2 text-caption text-ink-secondary">
        <StatusChip
          tone={completed ? 'success' : 'info'}
          label={t(completed ? 'checklistStatusCompleted' : 'checklistStatusInProgress')}
        />
        <span>{count}</span>
      </p>
    </div>
  );
}
