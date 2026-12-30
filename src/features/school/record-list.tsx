'use client';

import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from './cards-skeleton';
import { DeactivateDialog } from './deactivate-dialog';
import type { ErrorWords } from './errors';
import { useInstitutionGone } from './institutions/institution-switcher';
import { ReadFailed } from './read-failed';
import { RefreshFailed } from './refresh-failed';
import { useSchoolToast } from './toast';

/** What an action of a row carries, so that it is told apart from the same one of another row. */
export type RowActionProps = Pick<ButtonProps, 'aria-describedby' | 'aria-disabled'>;

/**
 * A School setup list: its records in a table, each edited in a dialog and deactivated after a question (PRD 6.5).
 * The page gives the words, the calls and the form.
 */
export function RecordList<T extends { id: string }>({
  list,
  ofInstitution = false,
  errors,
  readErrors = errors,
  caption,
  name,
  columns,
  empty,
  notice,
  alsoAdd,
  addLabel,
  editLabel,
  form,
  deactivation,
  busy = false,
  actions,
  onStart,
}: {
  list: UseQueryResult<T[]>;
  /** The list is of one Institution, so a 404 says the person no longer reaches it. */
  ofInstitution?: boolean;
  /** The screen's own words for the codes it knows better. */
  errors: ErrorWords;
  /** For the codes of the list's own read, where one means something else there than of a record. */
  readErrors?: ErrorWords;
  /** Names the table. */
  caption: string;
  /** The first column. `text` also names each row's actions. */
  name: {
    header: string;
    text: (record: T) => string;
    beside?: (record: T) => ReactNode;
    below?: (record: T) => ReactNode;
  };
  columns: Column<T>[];
  empty: { title: string; description: string };
  /** Said above the list. */
  notice?: ReactNode;
  /** Another way to add, beside the Add button of a list that has records. */
  alsoAdd?: ReactNode;
  addLabel: string;
  editLabel: string;
  /** The dialog that adds a record, or changes the one given. */
  form: (record: T | undefined, onClose: () => void) => ReactNode;
  deactivation: {
    label: string;
    title: (record: T) => string;
    consequence: string;
    done: (record: T) => string;
    /** A record that cannot be taken out of use has no button for it. */
    allowed?: (record: T) => boolean;
    write: Pick<UseMutationResult<unknown, Error, T>, 'mutate' | 'reset' | 'isPending' | 'error'>;
  };
  /** A change of the page's own is on its way: the rows say their buttons wait. */
  busy?: boolean;
  /** The page's own actions of a row, between Edit and Deactivate. `keepFocus` is for one whose button goes. */
  actions?: (record: T, named: RowActionProps, keepFocus: () => void) => ReactNode;
  /** Another change starts: what the page said of an earlier one no longer holds. */
  onStart?: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const nameId = useId();
  const gone = useInstitutionGone(ofInstitution ? list.error : null);
  // Where the keyboard goes when a change takes away the button that made it.
  const [addButton, keepFocus] = useFocusIfLost<HTMLButtonElement>();
  // What is open: the form, for a new record (`null`) or one of the list, or the question before deactivating one.
  const [editing, setEditing] = useState<T | null | undefined>(undefined);
  const [leaving, setLeaving] = useState<T | undefined>(undefined);

  if (list.isPending) return <CardsSkeleton />;
  if (!list.data || gone) {
    return (
      <ReadFailed
        error={list.error}
        // Of a list, a 404 is about its Institution, not about a record.
        words={gone ? undefined : readErrors}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void list.refetch()}
      />
    );
  }

  const open = (record: T | null) => {
    onStart?.();
    setEditing(record);
  };
  const add = (
    <Button ref={addButton} onClick={() => open(null)}>
      {addLabel}
    </Button>
  );
  const all: Column<T>[] = [
    {
      key: 'name',
      header: name.header,
      primary: true,
      cell: (record) => (
        <span className="flex min-w-0 flex-col items-start gap-1 max-md:items-end">
          <span className="flex flex-wrap items-center gap-2 max-md:justify-end">
            <span id={`${nameId}-${record.id}`} className="font-medium wrap-anywhere">
              {name.text(record)}
            </span>
            {name.beside?.(record)}
          </span>
          {name.below?.(record)}
        </span>
      ),
    },
    ...columns,
    {
      key: 'actions',
      header: t('webActions'),
      align: 'end',
      cell: (record) => {
        const named: RowActionProps = {
          'aria-describedby': `${nameId}-${record.id}`,
          'aria-disabled': busy || deactivation.write.isPending || undefined,
        };
        return (
          <span className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" {...named} onClick={() => open(record)}>
              {editLabel}
            </Button>
            {actions?.(record, named, keepFocus)}
            {(deactivation.allowed?.(record) ?? true) ? (
              <Button
                variant="tertiary"
                size="sm"
                {...named}
                onClick={() => {
                  onStart?.();
                  deactivation.write.reset();
                  setLeaving(record);
                }}
              >
                {deactivation.label}
              </Button>
            ) : null}
          </span>
        );
      },
    },
  ];

  return (
    <>
      {list.isError ? <RefreshFailed /> : null}
      {notice}
      {list.data.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {add}
          {alsoAdd}
        </div>
      ) : null}
      <DataTable
        caption={caption}
        columns={all}
        rows={list.data}
        getRowId={(record) => record.id}
        empty={<EmptyState title={empty.title} description={empty.description} action={add} />}
      />
      {editing !== undefined
        ? form(editing ?? undefined, () => {
            setEditing(undefined);
            keepFocus();
          })
        : null}
      {leaving ? (
        <DeactivateDialog
          title={deactivation.title(leaving)}
          consequence={deactivation.consequence}
          confirmLabel={deactivation.label}
          pending={deactivation.write.isPending}
          error={deactivation.write.error}
          words={errors}
          onCancel={() => {
            setLeaving(undefined);
            // The row may have gone while the question was open.
            keepFocus();
          }}
          onConfirm={() =>
            attempt(
              (settled) => deactivation.write.mutate(leaving, settled),
              () => {
                setLeaving(undefined);
                keepFocus();
                toast(deactivation.done(leaving));
              },
            )
          }
        />
      ) : null}
    </>
  );
}
