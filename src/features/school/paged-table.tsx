'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import type { Page } from '@/lib/api/lists';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import type { ListControls } from '@/lib/hooks/use-list-controls';
import { useWords } from '@/words/words';
import { CardsSkeleton } from './cards-skeleton';
import type { ErrorWords } from './errors';
import { ReadFailed } from './read-failed';
import { RefreshFailed } from './refresh-failed';

export const PAGE_SIZE = 20;

/** A page of records, with what stands in for it while it is read or cannot be. */
export function PagedTable<Row extends { id: string }>({
  list,
  controls,
  caption,
  columns,
  empty,
  errors,
  onOpen,
}: {
  list: UseQueryResult<Page<Row>>;
  controls: ListControls;
  caption: string;
  columns: Column<Row>[];
  /** What to say when there is nothing. */
  empty: ReactNode;
  /** The screen's own words for the codes it knows better. */
  errors?: ErrorWords;
  onOpen: (id: string) => void;
}) {
  const t = useWords();
  // A page that cannot be read takes the table and its pager away, and with them the keyboard: it goes to what
  // says why.
  const failure = useRef<HTMLDivElement>(null);
  const failed = list.isError && !list.data;
  // Try again that works takes its button away: the keyboard goes to the table it read.
  const [arrived, rescue] = useFocusIfLost<HTMLDivElement>();
  useEffect(() => {
    if (failed && document.activeElement === document.body) failure.current?.focus();
  }, [failed]);

  const total = list.data?.meta.totalItems;
  // A page that no longer exists, such as after students left, gives the last one there is.
  const beyond = list.data !== undefined && list.data.items.length === 0 && controls.page > 1;
  const { setPage } = controls;
  useEffect(() => {
    if (beyond) setPage(Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE)));
  }, [beyond, total, setPage]);

  return (
    <>
      {list.isPending ? <CardsSkeleton /> : null}
      {failed ? (
        <div ref={failure} tabIndex={-1} className="rounded-md">
          <ReadFailed error={list.error} words={errors} onRetry={() => void list.refetch().then(rescue)} />
        </div>
      ) : null}
      {list.data ? (
        <>
          {list.isError ? <RefreshFailed /> : null}
          <div ref={arrived} tabIndex={-1} className="rounded-lg">
            <DataTable
              caption={caption}
              columns={columns}
              rows={list.data.items}
              getRowId={(row) => row.id}
              onRowOpen={(row) => onOpen(row.id)}
              refreshing={list.isPlaceholderData}
              refreshingLabel={t('loading')}
              empty={empty}
              footer={
                <Pagination
                  page={controls.page}
                  pageSize={PAGE_SIZE}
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
          </div>
        </>
      ) : null}
    </>
  );
}
