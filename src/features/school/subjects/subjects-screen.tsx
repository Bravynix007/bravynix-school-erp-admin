'use client';

import { useId, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Mono } from '@/components/ui/mono';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { SUBJECT_ERRORS } from './errors';
import { SubjectDialog } from './subject-dialog';
import type { Subject } from './types';
import { useDeactivateSubject, useSubjects } from './use-subjects';

/** School setup → Subjects (SUB-01 to SUB-04), for Owners and Institution Admins. */
export function SubjectsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader title={t('subjectsTitle')} meta={t('subjectsDetail')} />
          <div className="flex flex-col gap-4">
            <Subjects />
          </div>
        </>
      )}
    </SetupOnly>
  );
}

function Subjects() {
  const t = useWords();
  const toast = useSchoolToast();
  const list = useSubjects();
  const deactivate = useDeactivateSubject();
  const attempt = useGuardedWrite();
  const nameId = useId();
  // Where the keyboard goes when a change takes away the button that made it.
  const [addButton, keepFocus] = useFocusIfLost<HTMLButtonElement>();
  // What is open: the form, for a new subject (`null`) or one of the list, or the question before deactivating one.
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined);
  const [leaving, setLeaving] = useState<Subject | undefined>(undefined);

  if (list.isPending) return <CardsSkeleton />;
  if (!list.data) {
    return <ReadFailed error={list.error} onRetry={() => void list.refetch()} />;
  }

  const add = (
    <Button ref={addButton} onClick={() => setEditing(null)}>
      {t('subjectAdd')}
    </Button>
  );
  const columns: Column<Subject>[] = [
    {
      key: 'name',
      header: t('subjectName'),
      primary: true,
      cell: (subject) => (
        <span id={`${nameId}-${subject.id}`} className="font-medium wrap-anywhere">
          {subject.name}
        </span>
      ),
    },
    {
      key: 'code',
      header: t('subjectCode'),
      cell: (subject) => (subject.code ? <Mono className="wrap-anywhere">{subject.code}</Mono> : '—'),
    },
    {
      key: 'actions',
      header: t('webActions'),
      align: 'end',
      cell: (subject) => {
        const named = { 'aria-describedby': `${nameId}-${subject.id}` };
        return (
          <span className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" {...named} onClick={() => setEditing(subject)}>
              {t('subjectEdit')}
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              {...named}
              onClick={() => {
                deactivate.reset();
                setLeaving(subject);
              }}
            >
              {t('subjectDeactivate')}
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <>
      {list.isError ? <RefreshFailed /> : null}
      {list.data.length > 0 ? <div>{add}</div> : null}
      <DataTable
        caption={t('subjectsTitle')}
        columns={columns}
        rows={list.data}
        getRowId={(subject) => subject.id}
        empty={
          <EmptyState title={t('subjectsEmptyTitle')} description={t('subjectsEmptyMessage')} action={add} />
        }
      />
      {editing !== undefined ? (
        <SubjectDialog
          subject={editing ?? undefined}
          onClose={() => {
            setEditing(undefined);
            keepFocus();
          }}
        />
      ) : null}
      {leaving ? (
        <DeactivateDialog
          title={t('subjectDeactivateTitle', { name: leaving.name })}
          consequence={t('subjectDeactivateMessage')}
          confirmLabel={t('subjectDeactivate')}
          pending={deactivate.isPending}
          error={deactivate.error}
          words={SUBJECT_ERRORS}
          onCancel={() => setLeaving(undefined)}
          onConfirm={() =>
            attempt(
              (settled) => deactivate.mutate(leaving, settled),
              () => {
                setLeaving(undefined);
                keepFocus();
                toast(t('subjectDeactivated', { name: leaving.name }));
              },
            )
          }
        />
      ) : null}
    </>
  );
}
