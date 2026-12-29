'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/shell/page-header';
import { LinkButton } from '@/components/ui/link-button';
import { formatInstant } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { CardList } from '../card-list';
import { ChecklistProgress } from './checklist-progress';
import { checklistHref } from './checklists-href';
import { CHECKLIST_ERRORS } from './errors';
import { useChecklists } from './use-checklists';

/** "My Checklists" (PRD 7.10): the person's own, with their progress. Private to the person, in every role. */
export function ChecklistsScreen() {
  const t = useWords();
  const checklists = useChecklists();
  return (
    <>
      <PageHeader
        title={t('checklistsTitle')}
        actions={<LinkButton href="/school/checklists/add">{t('checklistsAdd')}</LinkButton>}
      />
      <div className="max-w-3xl">
        <CardList
          list={checklists}
          words={CHECKLIST_ERRORS}
          emptyTitle={t('checklistsEmptyTitle')}
          emptyMessage={t('checklistsEmptyMessage')}
        >
          {(checklist) => (
            <div className="relative flex flex-col gap-2 p-4 hover:bg-sunken/50">
              <p className="text-body font-semibold break-words">
                <Link
                  href={checklistHref(checklist.id)}
                  className="after:absolute after:inset-0 hover:underline"
                >
                  {checklist.title}
                </Link>
              </p>
              <ChecklistProgress checklist={checklist} />
              <p className="text-caption text-ink-secondary">{formatInstant(checklist.updatedAt)}</p>
            </div>
          )}
        </CardList>
      </div>
    </>
  );
}
