'use client';

import { useEffect, useRef, useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { OperationStatusChip } from '@/components/ui/operation-status-chip';
import { useToast } from '@/components/ui/toast';
import { RunStatus, inProgress } from '@/lib/api/operations';
import { formatCount } from '@/lib/format/count';
import { formatInstant } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { DOWNLOAD_OVERRIDES, FAILURE_COPY, START_EXPORT_OVERRIDES } from './exports-copy';
import { StartExportDialog } from './start-export-dialog';
import type { ExportRun } from './types';
import { useDownloadExport, useRecentExports, useStartExport } from './use-exports';

/** What a run holds once it has finished, or why it has not. */
function outcome(run: ExportRun): string {
  if (run.runStatus === RunStatus.Failed) {
    return run.error ? (FAILURE_COPY[run.error.code] ?? run.error.message) : 'It stopped before it finished.';
  }
  if (run.result === null)
    return run.runStatus === RunStatus.Queued ? 'Waiting to start' : 'Writing the files';
  const rows = run.result.tables.reduce((sum, table) => sum + table.rows, 0);
  return `${formatCount(run.result.tables.length)} files, ${formatCount(rows)} rows`;
}

/**
 * The Export tab of an Institution (PLT-38, PLT-50 to PLT-52; PRD decision 36): starts Super Admin's full export of
 * the Institution, for a school that leaves or a legal request, and lists the runs of the last 7 days. While one is
 * Queued or Running the list is asked again on the API design 16.2 rhythm; a Completed run offers its ZIP.
 */
export function ExportTab({
  institutionId,
  institutionName,
}: {
  institutionId: string;
  institutionName: string;
}) {
  const recent = useRecentExports(institutionId);
  const start = useStartExport(institutionId);
  const download = useDownloadExport();
  const toast = useToast();
  const attempt = useGuardedWrite();
  const [starting, setStarting] = useState(false);
  // After a start the Export data button is disabled while the run goes, so focus goes to the list the run joins.
  const recentHeading = useRef<HTMLHeadingElement>(null);
  // Set by a start; the render that closes the dialog moves focus after the dialog has given it back to the button.
  const focusRecent = useRef(false);
  useEffect(() => {
    if (!focusRecent.current) return;
    focusRecent.current = false;
    recentHeading.current?.focus();
  });

  // Only a list that never loaded replaces the tab: a failed poll keeps the runs shown and any open dialog.
  if (recent.isError && !recent.data) {
    return (
      <div className="pt-4">
        <LoadFailed
          error={recent.error}
          onRetry={() => void recent.refetch()}
          list={{ href: '/institutions', label: 'Institutions' }}
        />
      </div>
    );
  }

  const runs = recent.data?.items ?? [];
  const running = runs.some((run) => inProgress(run.runStatus));
  const columns: Column<ExportRun>[] = [
    {
      key: 'createdAt',
      header: 'Started',
      primary: true,
      cell: (run) => <span className="tabular">{formatInstant(run.createdAt)}</span>,
    },
    {
      key: 'kind',
      header: 'Kind',
      cell: (run) => (run.includesSensitive ? 'Legal request' : 'Standard'),
    },
    { key: 'status', header: 'Status', cell: (run) => <OperationStatusChip runStatus={run.runStatus} /> },
    { key: 'outcome', header: 'Contents', cell: (run) => outcome(run) },
    {
      key: 'download',
      header: 'File',
      align: 'end',
      cell: (run) =>
        run.runStatus === RunStatus.Completed ? (
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Download the export started ${formatInstant(run.createdAt)}`}
            loading={download.isPending && download.variables === run.id}
            onClick={() => download.mutate(run.id)}
          >
            Download
          </Button>
        ) : (
          <span className="text-ink-tertiary">—</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 pt-4">
      <section
        aria-label="Full export"
        className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-line bg-surface p-6"
      >
        <div className="max-w-prose">
          <h2 className="text-h3 font-semibold">Full export</h2>
          <p className="mt-1 text-body text-ink-secondary">
            All of this Institution’s data as CSV files in one ZIP, for a school that leaves BravyNix or a
            legal request. Aadhaar numbers and reported chats are left out unless it is a legal request. Each
            file is kept for 7 days.
          </p>
          {running ? (
            <p id="export-running" className="mt-2 text-caption text-ink-secondary">
              An export is running. You can start another when it finishes.
            </p>
          ) : null}
        </div>
        <Button
          variant="primary"
          disabled={running}
          aria-describedby={running ? 'export-running' : undefined}
          onClick={() => setStarting(true)}
        >
          Export data
        </Button>
      </section>

      {download.isError ? <WriteError error={download.error} overrides={DOWNLOAD_OVERRIDES} /> : null}

      <section aria-label="Recent exports" className="flex flex-col gap-3">
        <h2 ref={recentHeading} tabIndex={-1} className="text-h3 font-semibold">
          Recent exports
        </h2>
        <DataTable
          caption="Recent exports"
          columns={columns}
          rows={runs}
          getRowId={(run) => run.id}
          loading={recent.isPending}
          empty={
            <EmptyState
              title="No exports in the last 7 days"
              description="An export and its file are removed 7 days after it finishes."
            />
          }
        />
      </section>

      {starting ? (
        <StartExportDialog
          institutionName={institutionName}
          write={{ pending: start.isPending, error: start.error, overrides: START_EXPORT_OVERRIDES }}
          onEdit={() => {
            if (start.isError) start.reset();
          }}
          onClose={() => {
            start.reset();
            setStarting(false);
          }}
          onSubmit={(body, key) =>
            attempt(
              (settled) => start.mutate({ body, key }, settled),
              () => {
                setStarting(false);
                focusRecent.current = true;
                toast.success('Export started. It appears below when it is ready.');
              },
            )
          }
        />
      ) : null}
    </div>
  );
}
