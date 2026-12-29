'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { DeleteButton } from '../delete-button';
import { DetailCard } from '../details';
import { isGone } from '../gone';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { ChecklistPoints } from './checklist-points';
import { ChecklistProgress } from './checklist-progress';
import { ChecklistTextDialog } from './checklist-text-dialog';
import { checklistsApi } from './checklists-api';
import { CHECKLIST_ERRORS } from './errors';
import { MAX_CHECKLIST_TITLE, MAX_POINT } from './limits';
import { useChecklist, useDeleteChecklist } from './use-checklists';

/** One checklist (PRD 7.10): its points, a new name and its deletion (CHK-03 to CHK-09). */
export function ChecklistScreen() {
  const t = useWords();
  return (
    <ChosenRecord notFound={t('errorChecklistNotFound')}>{(id) => <ChecklistById id={id} />}</ChosenRecord>
  );
}

function ChecklistById({ id }: { id: string }) {
  const t = useWords();
  const query = useChecklist(id);
  const remove = useDeleteChecklist(id);
  const [asked, setAsked] = useState<'rename' | 'point' | null>(null);
  // A checklist that was deleted is not shown from what was read before.
  const checklist = isGone(query.error) ? undefined : query.data;
  // The keyboard stays on the page when the buttons go, as for one found gone, and when Try again does.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(checklist !== undefined);
  const title = checklist?.title ?? t('checklistTitle');
  // A dialog stays until it is closed, so that what was typed and why it was refused are not lost.
  const close = () => {
    setAsked(null);
    rescue();
  };
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      <PageHeader
        title={title}
        actions={
          checklist ? (
            <>
              <Button variant="secondary" onClick={() => setAsked('rename')}>
                {t('checklistRename')}
              </Button>
              <DeleteButton
                label={t('checklistDelete')}
                title={t('checklistDeleteTitle')}
                consequence={t('checklistDeleteMessage')}
                confirmLabel={t('checklistDeleteConfirm')}
                remove={remove}
                words={CHECKLIST_ERRORS}
                done={t('checklistDeleted')}
                back="/school/checklists"
              />
            </>
          ) : undefined
        }
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[{ label: t('checklistsTitle'), href: '/school/checklists' }, { label: title }]}
          />
        }
      />
      {checklist ? (
        <div className="flex max-w-3xl flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <DetailCard>
            <ChecklistProgress checklist={checklist} />
          </DetailCard>
          <ChecklistPoints checklist={checklist} onAdd={() => setAsked('point')} />
        </div>
      ) : query.isError ? (
        <ReadFailed
          error={query.error}
          words={CHECKLIST_ERRORS}
          onRetry={() => void query.refetch().then(rescue)}
        />
      ) : (
        <CardsSkeleton />
      )}
      {asked === 'rename' ? (
        <ChecklistTextDialog
          checklistId={id}
          field="title"
          title={t('checklistRename')}
          message={t('checklistRenameMessage')}
          label={t('checklistNameLabel')}
          missing={t('checklistNameTooShort')}
          submitLabel={t('checklistRenameConfirm')}
          maxLength={MAX_CHECKLIST_TITLE}
          send={(name) => checklistsApi.rename(id, name)}
          onClose={close}
        />
      ) : null}
      {asked === 'point' ? (
        <ChecklistTextDialog
          checklistId={id}
          field="text"
          title={t('checklistAddPointTitle')}
          message={t('checklistAddPointMessage')}
          label={t('checklistPointLabel')}
          missing={t('checklistPointTooShort')}
          submitLabel={t('checklistPointAdd')}
          maxLength={MAX_POINT}
          send={(text) => checklistsApi.addPoint(id, text)}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
