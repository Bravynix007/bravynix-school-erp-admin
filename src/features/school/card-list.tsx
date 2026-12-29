'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { CardsSkeleton } from './cards-skeleton';
import type { ErrorWords } from './errors';
import { ReadFailed } from './read-failed';
import { RefreshFailed } from './refresh-failed';

/** A read list of things that each open a page, one under another in a card. */
export function CardList<T extends { id: string }>({
  list,
  words,
  emptyTitle,
  emptyMessage,
  children,
}: {
  list: UseQueryResult<T[]>;
  /** The page's own words for the codes it knows better. */
  words?: ErrorWords;
  emptyTitle: string;
  emptyMessage: string;
  /** A whole row, with its padding, so that all of it can open the item. */
  children: (item: T) => ReactNode;
}) {
  // Try again goes once the list is read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
      {list.data && list.isError ? <RefreshFailed /> : null}
      {!list.data ? (
        list.isError ? (
          <ReadFailed error={list.error} words={words} onRetry={() => void list.refetch().then(rescue)} />
        ) : (
          <CardsSkeleton />
        )
      ) : list.data.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyMessage} />
      ) : (
        <ul className="divide-y divide-line-subtle overflow-hidden rounded-xl border border-line bg-surface">
          {list.data.map((item) => (
            <li key={item.id} className="min-w-0">
              {children(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
