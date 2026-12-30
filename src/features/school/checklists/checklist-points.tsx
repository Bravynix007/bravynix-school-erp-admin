'use client';

import { IconX } from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { isGone } from '../gone';
import { WriteFailed } from '../write-failed';
import { checklistsApi } from './checklists-api';
import { CHECKLIST_ERRORS } from './errors';
import { MAX_POINTS } from './limits';
import { isCompleted, type Checklist } from './types';
import { useChangeChecklist } from './use-checklists';

/** The points of a checklist, to tick and remove, with Add point and Mark All Done (CHK-06 to CHK-09). */
export function ChecklistPoints({ checklist, onAdd }: { checklist: Checklist; onAdd: () => void }) {
  const t = useWords();
  const change = useChangeChecklist(checklist.id);
  // One change at a time; a press meanwhile does nothing.
  const guarded = useGuardedWrite();
  const make = (write: () => Promise<Checklist>) => guarded((settled) => change.mutate(write, settled));
  const busy = change.isPending;

  // A removed point, and Mark All Done once all are ticked, take the keyboard with them.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const shown = `${checklist.items.map((item) => item.id).join()} ${checklist.status}`;
  const was = useRef(shown);
  useEffect(() => {
    if (was.current !== shown) rescue();
    was.current = shown;
  }, [shown, rescue]);

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
      {/* One not found is a point removed elsewhere, which the read again drops: a checklist gone says so itself. */}
      {change.error && !isGone(change.error) ? (
        <WriteFailed error={change.error} words={CHECKLIST_ERRORS} />
      ) : null}
      {checklist.items.length === 0 ? (
        <p className="text-body">{t('checklistNoPoints')}</p>
      ) : (
        <ul className="divide-y divide-line-subtle rounded-xl border border-line bg-surface">
          {checklist.items.map((item) => {
            const textId = `point-${item.id}`;
            return (
              <li key={item.id} className="flex items-start gap-2 px-4 py-1">
                <Checkbox
                  className="min-w-0 flex-1"
                  label={<span id={textId}>{item.text}</span>}
                  checked={item.isDone}
                  aria-disabled={busy || undefined}
                  onChange={(event) => {
                    const done = event.target.checked;
                    make(() => checklistsApi.setDone(checklist.id, item.id, done));
                  }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-1 shrink-0"
                  aria-describedby={textId}
                  aria-disabled={busy || undefined}
                  onClick={() => make(() => checklistsApi.removePoint(checklist.id, item.id))}
                >
                  <IconX size={16} aria-hidden="true" />
                  <span className="sr-only">{t('checklistRemovePoint')}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          aria-disabled={busy || checklist.progress.total >= MAX_POINTS || undefined}
          onClick={onAdd}
        >
          {t('checklistAddPoint')}
        </Button>
        {!isCompleted(checklist) && checklist.items.length > 0 ? (
          <Button
            aria-disabled={busy || undefined}
            onClick={() => make(() => checklistsApi.markAllDone(checklist.id))}
          >
            {t('checklistMarkAllDone')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
