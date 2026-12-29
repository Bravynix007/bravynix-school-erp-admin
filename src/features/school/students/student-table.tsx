'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Mono } from '@/components/ui/mono';
import { Pagination } from '@/components/ui/pagination';
import { StatusChip } from '@/components/ui/status-chip';
import type { Page } from '@/lib/api/lists';
import type { ListControls } from '@/lib/hooks/use-list-controls';
import { useWords, type Translate } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import type { StudentSummary } from './types';

export const STUDENT_PAGE_SIZE = 20;

/** The columns every list of students has: who they are, where they sit and their roll number. */
export function studentColumns(
  t: Translate,
  sections: { id: string; name: string }[],
): Column<StudentSummary>[] {
  return [
    {
      key: 'name',
      header: t('studentProfileTitle'),
      primary: true,
      cell: (student) => (
        <span className="flex min-w-0 items-center gap-3 max-md:justify-end">
          <PersonAvatar name={fullName(student)} photoFileId={student.photoFileId} />
          <span className="flex min-w-0 flex-wrap items-center gap-2 max-md:justify-end">
            <span className="font-medium wrap-anywhere">{fullName(student)}</span>
            {student.isBlocked ? <StatusChip tone="error" label={t('studentsBlocked')} /> : null}
          </span>
        </span>
      ),
    },
    {
      key: 'place',
      header: t('studentFormPlacement'),
      // Nothing for a section that is no longer offered.
      cell: (student) => (
        <span className="wrap-anywhere">
          {sections.find((section) => section.id === student.placement.sectionId)?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'roll',
      header: t('studentRollNumber'),
      cell: (student) => <Mono className="wrap-anywhere">{student.placement.rollNumber}</Mono>,
    },
  ];
}

/** A page of students, with what stands in for it while it is read or cannot be. */
export function StudentTable({
  list,
  controls,
  caption,
  columns,
  empty,
  onOpen,
}: {
  list: UseQueryResult<Page<StudentSummary>>;
  controls: ListControls;
  caption: string;
  columns: Column<StudentSummary>[];
  /** What to say when there is nobody. */
  empty: ReactNode;
  onOpen: (id: string) => void;
}) {
  const t = useWords();
  // A page that cannot be read takes the table and its pager away, and with them the keyboard: it goes to what
  // says why.
  const failure = useRef<HTMLDivElement>(null);
  const failed = list.isError && !list.data;
  useEffect(() => {
    if (failed && document.activeElement === document.body) failure.current?.focus();
  }, [failed]);

  const total = list.data?.meta.totalItems;
  // A page that no longer exists, such as after students left, gives the last one there is.
  const beyond = list.data !== undefined && list.data.items.length === 0 && controls.page > 1;
  const { setPage } = controls;
  useEffect(() => {
    if (beyond) setPage(Math.max(1, Math.ceil((total ?? 0) / STUDENT_PAGE_SIZE)));
  }, [beyond, total, setPage]);

  return (
    <>
      {list.isPending ? <CardsSkeleton /> : null}
      {failed ? (
        <div ref={failure} tabIndex={-1} className="rounded-md">
          <ReadFailed error={list.error} onRetry={() => void list.refetch()} />
        </div>
      ) : null}
      {list.data ? (
        <>
          {list.isError ? <RefreshFailed /> : null}
          <DataTable
            caption={caption}
            columns={columns}
            rows={list.data.items}
            getRowId={(student) => student.id}
            onRowOpen={(student) => onOpen(student.id)}
            refreshing={list.isPlaceholderData}
            refreshingLabel={t('loading')}
            empty={empty}
            footer={
              <Pagination
                page={controls.page}
                pageSize={STUDENT_PAGE_SIZE}
                total={list.data.meta.totalItems}
                onPageChange={controls.setPage}
                labels={{
                  nav: t('webPages'),
                  range: (from, to, count) => t('webShownRange', { from, to, total: count }),
                  previous: t('webPreviousPage'),
                  next: t('webNextPage'),
                  page: (page, pages) => t('webPageOf', { page, total: pages }),
                }}
              />
            }
          />
        </>
      ) : null}
    </>
  );
}
