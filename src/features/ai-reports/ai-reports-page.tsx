'use client';

import { useMemo } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { FilterBar } from '@/components/ui/filter-bar';
import { StatusChip } from '@/components/ui/status-chip';
import { useSocietyList } from '@/features/societies/use-societies';
import { ApiError } from '@/lib/api/api-error';
import { apiErrorMessage } from '@/lib/api/error-copy';
import { formatInstant } from '@/lib/format/date';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { AiReportSheet } from './ai-report-sheet';
import { reasonName, STATUS_OPTIONS, statusName, statusToneOf } from './ai-report-text';
import type { AiReport } from './types';
import { useAiReportList } from './use-ai-reports';

const PAGE_SIZE = 25;
const SOCIETIES = 100;

const LIST_ERROR_COPY: Record<string, string> = {
  CURSOR_INVALID: 'The queue changed while you were reading it. Try again to start from the newest report.',
};

/**
 * PLT-34: every AI report with its Society and Institution named, newest first (PRD 9.6). The status and Society
 * filters and the open report are in the URL, so a refresh or a shared link shows the same queue (DESIGN.md 13).
 */
export function AiReportsPage() {
  const [status, setStatus] = useUrlState('status', '', (value) =>
    STATUS_OPTIONS.some((option) => option.value === value),
  );
  const [societyId, setSocietyId] = useUrlState('society', '');
  const [openId, setOpenId] = useUrlState('report', '');

  const societies = useSocietyList({ page: 1, limit: SOCIETIES, sort: 'name', q: '', status: '' });
  const societyOptions = useMemo(
    () => (societies.data?.items ?? []).map((society) => ({ value: society.id, label: society.name })),
    [societies.data],
  );

  const query = {
    ...(status ? { reportStatus: Number(status) } : {}),
    ...(societyId ? { societyId } : {}),
    limit: PAGE_SIZE,
  };
  const list = useAiReportList(query);
  const reports = list.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = status !== '' || societyId !== '';
  const noun = reports.length === 1 ? 'report' : 'reports';
  const count =
    list.data === undefined ? '' : `${reports.length} ${noun}${list.hasNextPage ? ' so far' : ''}`;

  const columns: Column<AiReport>[] = [
    {
      key: 'createdAt',
      header: 'Reported',
      primary: true,
      cell: (row) => <span className="tabular">{formatInstant(row.createdAt)}</span>,
    },
    {
      key: 'institution',
      header: 'Institution',
      cell: (row) => (
        <>
          <span className="font-medium">{row.institution.name}</span>
          <span className="block text-caption text-ink-secondary">{row.society.name}</span>
        </>
      ),
    },
    { key: 'reason', header: 'Reason', cell: (row) => reasonName(row.reason) },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusChip tone={statusToneOf(row.reportStatus)} label={statusName(row.reportStatus)} />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="AI reports"
        meta="Answers that students or parents reported, newest first. Open one to read the chat and set its status."
      />
      <div role="group" aria-label="AI reports" className="flex flex-col gap-4">
        <FilterBar
          filters={[
            {
              key: 'status',
              label: 'Status',
              options: STATUS_OPTIONS,
              value: status,
              onChange: setStatus,
            },
            {
              key: 'society',
              label: 'Society',
              options: societyOptions,
              value: societyId,
              onChange: setSocietyId,
            },
          ]}
          countLabel={count}
        />
        {list.isError && !list.data ? (
          <LoadFailed
            error={list.error}
            onRetry={() => void list.refetch()}
            list={{ href: '/dashboard', label: 'the dashboard' }}
          />
        ) : (
          <DataTable
            caption="AI reports"
            columns={columns}
            rows={reports}
            getRowId={(row) => row.id}
            loading={list.isPending}
            refreshing={list.isFetching && !list.isFetchingNextPage && !list.isPending}
            selectedId={openId || undefined}
            onRowOpen={(row) => setOpenId(row.id)}
            empty={
              filtered ? (
                <EmptyState title="No reports match" description="Clear the filters to see every report." />
              ) : (
                <EmptyState
                  title="No reports yet"
                  description="A report appears here when a student or parent reports an answer of the AI assistant."
                />
              )
            }
            footer={
              <div className="flex flex-col items-center gap-3 p-4">
                {list.isFetchNextPageError ? (
                  <ErrorBanner
                    message={apiErrorMessage(list.error, LIST_ERROR_COPY)}
                    code={list.error instanceof ApiError ? list.error.code : undefined}
                    requestId={
                      list.error instanceof ApiError ? (list.error.requestId ?? undefined) : undefined
                    }
                  />
                ) : null}
                {list.hasNextPage ? (
                  <Button
                    variant="secondary"
                    loading={list.isFetchingNextPage}
                    onClick={() => void list.fetchNextPage()}
                  >
                    Load more
                  </Button>
                ) : reports.length > 0 ? (
                  <p className="text-caption text-ink-secondary">That is every report for these filters.</p>
                ) : null}
              </div>
            }
          />
        )}
      </div>
      {openId ? <AiReportSheet id={openId} onClose={() => setOpenId('')} /> : null}
    </>
  );
}
