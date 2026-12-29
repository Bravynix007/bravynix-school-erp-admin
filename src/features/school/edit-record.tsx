'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { Fragment, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { CardsSkeleton } from './cards-skeleton';
import { ReadFailed, retryFailed } from './read-failed';
import { RefreshFailed } from './refresh-failed';
import type { useEditRead } from './use-edit-read';

/**
 * The body of a record's edit page. The form starts from a read made since the page opened, and from the `lists` it
 * needs. Reading again after someone else saved first starts it over.
 *
 * `formRef` and `edit` are what `useEditRead(query)` gives, called where the query is read: a reload is then drawn
 * with what it read.
 */
export function EditRecord<T>({
  query,
  formRef,
  edit,
  notFound,
  removed,
  lists = [],
  children,
}: {
  query: UseQueryResult<T>;
  formRef: ReturnType<typeof useEditRead<T>>['form'];
  edit: Omit<ReturnType<typeof useEditRead<T>>, 'form'>;
  notFound: string;
  /** Says a record was taken out of use, so that it takes no edit. */
  removed?: (record: T) => boolean;
  lists?: UseQueryResult[];
  /** `reload` reads the record again. */
  children: (record: T, reload: () => Promise<void>) => ReactNode;
}) {
  const out = edit.record !== undefined && removed?.(edit.record) === true;
  // The keyboard stays on the page when the form goes, as for a record found gone on saving, and when Try again does.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(edit.record !== undefined && !out);
  const failed = [query, ...lists].find((read) => read.isError);

  const body = () => {
    if (out) return <EmptyState title={notFound} />;
    if (edit.record && lists.every((list) => list.data !== undefined)) {
      return (
        <div ref={formRef} className="flex flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <Fragment key={edit.key}>{children(edit.record, edit.startAgain)}</Fragment>
        </div>
      );
    }
    return failed ? (
      <ReadFailed
        error={failed.error}
        notFound={notFound}
        onRetry={() => void retryFailed([query, ...lists]).then(rescue)}
      />
    ) : (
      <CardsSkeleton />
    );
  };
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      {body()}
    </div>
  );
}
