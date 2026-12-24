'use client';

import { IconSend } from '@tabler/icons-react';
import { useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { formatCount } from '@/lib/format/count';
import { formatStamp } from '@/lib/format/date';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { MessageComposer } from './message-composer';
import { AUDIENCES } from './message-form';
import type { Message } from './types';
import { useMessageList } from './use-messages';

const PAGE_SIZE = 20;

const COLUMNS: Column<Message>[] = [
  {
    key: 'message',
    header: 'Message',
    primary: true,
    cell: (row) => (
      // A link or a word with no space must break, or it widens the column and the table's box cuts off the rest.
      <span className="block wrap-anywhere">
        <span className="block font-medium">{row.title}</span>
        <span className="block text-caption whitespace-pre-line text-ink-secondary">{row.body}</span>
      </span>
    ),
  },
  { key: 'audience', header: 'To', cell: (row) => AUDIENCES[row.audienceType].short },
  {
    key: 'people',
    header: 'People',
    align: 'end',
    cell: (row) => <span className="tabular">{formatCount(row.recipientCount)}</span>,
  },
  {
    key: 'sent',
    header: 'Sent',
    cell: (row) => (
      <span className="text-caption text-ink-secondary tabular">
        {formatStamp(row.createdBy, row.createdAt)}
      </span>
    ),
  },
];

/** PLT-55 and PLT-56: what has been sent to every school, newest first, and where a new message starts. */
export function MessagesPage() {
  const controls = useListControls('-createdAt');
  const list = useMessageList(controls.page, PAGE_SIZE);
  const [composing, setComposing] = useState(false);

  return (
    <>
      <PageHeader
        title="Messages"
        meta="Notices to the people of every school."
        actions={
          <Button icon={<IconSend size={16} aria-hidden="true" />} onClick={() => setComposing(true)}>
            New message
          </Button>
        }
      />
      {list.isError ? (
        <LoadFailed
          error={list.error}
          onRetry={() => void list.refetch()}
          list={{ href: '/dashboard', label: 'the dashboard' }}
        />
      ) : (
        <DataTable
          caption="Messages sent"
          columns={COLUMNS}
          rows={list.data?.items ?? []}
          getRowId={(row) => row.id}
          loading={list.isPending}
          refreshing={list.isPlaceholderData}
          empty={
            <EmptyState title="No messages yet" description="What you send to every school is listed here." />
          }
          footer={
            list.data ? (
              <Pagination
                page={controls.page}
                pageSize={PAGE_SIZE}
                total={list.data.meta.totalItems}
                onPageChange={controls.setPage}
                noun="messages"
              />
            ) : undefined
          }
        />
      )}
      {composing ? <MessageComposer onClose={() => setComposing(false)} /> : null}
    </>
  );
}
