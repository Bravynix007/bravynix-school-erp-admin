'use client';

import { IconPencil } from '@tabler/icons-react';
import { useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { formatStamp } from '@/lib/format/date';
import type { AppPlatform, AppVersion } from './types';
import { UpdateDialog } from './update-dialog';
import { PLATFORMS } from './update-form';
import { useAppVersions } from './use-app-updates';

/** PLT-57 and PLT-58: which versions of the mobile app may still be used, for each platform. */
export function AppUpdatesPage() {
  const list = useAppVersions();
  const [editing, setEditing] = useState<AppPlatform | null>(null);
  const row = list.data?.find((item) => item.platform === editing);

  const columns: Column<AppVersion>[] = [
    {
      key: 'app',
      header: 'App',
      primary: true,
      cell: (item) => <span className="font-medium">{PLATFORMS[item.platform].name}</span>,
    },
    {
      key: 'minimum',
      header: 'Oldest version allowed',
      cell: (item) =>
        item.minimumVersion === null ? (
          <span className="text-ink-secondary">Any version</span>
        ) : (
          <span className="tabular">{item.minimumVersion}</span>
        ),
    },
    {
      key: 'link',
      header: 'Download link',
      cell: (item) => <span className="break-all">{item.updateUrl ?? 'Not set'}</span>,
    },
    {
      key: 'changed',
      header: 'Last changed',
      cell: (item) => (
        <span className="text-caption text-ink-secondary tabular">
          {item.version === 1 ? 'Never' : formatStamp(item.updatedBy, item.updatedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (item) => (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Change ${PLATFORMS[item.platform].name}`}
          icon={<IconPencil size={16} aria-hidden="true" />}
          onClick={() => setEditing(item.platform)}
        >
          Change
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="App updates" meta="Make people with an old version of the mobile app update it." />
      {list.isError ? (
        <LoadFailed
          error={list.error}
          onRetry={() => void list.refetch()}
          list={{ href: '/dashboard', label: 'the dashboard' }}
        />
      ) : (
        <DataTable
          caption="App versions"
          columns={columns}
          rows={list.data ?? []}
          getRowId={(item) => String(item.platform)}
          loading={list.isPending}
          empty={<EmptyState title="Nothing to set" description="The server named no app platform." />}
        />
      )}
      {row ? (
        <UpdateDialog
          key={`${row.platform}:${row.version}`}
          row={row}
          onReload={() => void list.refetch()}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}
