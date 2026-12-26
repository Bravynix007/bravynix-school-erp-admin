'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Pagination } from '@/components/ui/pagination';
import { ProgressBar } from '@/components/ui/progress';
import { StatusChip } from '@/components/ui/status-chip';
import { useToast } from '@/components/ui/toast';
import { formatCount } from '@/lib/format/count';
import { todayIst } from '@/lib/format/date';
import { formatMoney } from '@/lib/format/money';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { AiCostCard } from './ai-cost-card';
import { AiSettingsDialog } from './ai-settings-dialog';
import { AI_SETTINGS_ERROR_COPY } from './ai-usage-copy';
import { aiState, billForQuestions, billOf, formatTokens, monthOptions } from './ai-usage-rules';
import type { AiPlatformInfo, AiSettingsBody, AiUsageRow, AiUsageSort } from './types';
import { useAiUsage, useSetAiSettings } from './use-ai-usage';

const PAGE_SIZE = 20;

const SORT_OPTIONS = [{ value: 'capUsedPercent', label: 'Most of the cap used' }];

/**
 * PLT-46 and PLT-47 (PRD 9.6): the AI use of every Institution this month, largest first, with its cap and its
 * switch. A row opens the settings dialog. The month, search, sort and page are in the URL (DESIGN.md 13).
 */
export function AiUsagePage() {
  const controls = useListControls('-createdAt');
  const today = todayIst();
  const months = monthOptions(today);
  const currentMonth = months[0]!.value;
  const [month, setMonth] = useUrlState('month', '', (value) =>
    months.some((option) => option.value === value),
  );
  const [editing, setEditing] = useState('');
  // `sort` in the URL belongs to the table's own sort, which this list does not have: the API sorts by one field, largest first.
  const [sort, setSort] = useUrlState('by', 'questionsThisMonth', (value) =>
    SORT_OPTIONS.some((option) => option.value === value),
  ) as [AiUsageSort, (value: string) => void];
  const list = useAiUsage({ month, q: controls.q, sort, page: controls.page, limit: PAGE_SIZE });
  const total = list.data?.meta.totalItems;
  const noun = total === 1 ? 'Institution' : 'Institutions';
  const filtered = controls.q !== '' || month !== '' || sort !== 'questionsThisMonth';
  const row = list.data?.items.find((item) => item.institutionId === editing);
  const shownMonth = months.find((option) => option.value === (month || currentMonth))!;

  // Five columns: more would not fit beside the menu on a 1024 px screen, and the table never scrolls sideways.
  const columns: Column<AiUsageRow>[] = [
    {
      key: 'institution',
      header: 'Institution',
      primary: true,
      cell: (item) => (
        // The least width keeps names from breaking inside words when the figures beside them are long.
        <span className="block min-w-32 wrap-anywhere">
          <span className="font-medium">{item.institutionName}</span>
          <span className="block text-caption text-ink-secondary">{item.societyName}</span>
        </span>
      ),
    },
    {
      key: 'questionsThisMonth',
      header: 'This month',
      align: 'end',
      cell: (item) => (
        <span className="tabular">
          {formatCount(item.questionsThisMonth)}
          <span className="block text-caption whitespace-nowrap text-ink-secondary">
            {formatCount(item.questionsToday)} today
          </span>
        </span>
      ),
    },
    { key: 'cap', header: 'Cap used', cell: (item) => <CapMeter row={item} /> },
    {
      key: 'cost',
      header: 'Cost incl. GST',
      align: 'end',
      // The tokens sit under the cost they make: a column of their own leaves no room at 1024 px.
      cell: (item) => (
        <span className="tabular">
          {formatMoney(billOf(Number(item.estimatedCostInr)).total)}
          <span className="block text-caption text-ink-secondary">
            <span className="whitespace-nowrap">{formatTokens(item.inputTokensThisMonth)} tokens in,</span>{' '}
            <span className="whitespace-nowrap">{formatTokens(item.outputTokensThisMonth)} out</span>
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'AI',
      cell: (item) => {
        const state = aiState(item);
        return <StatusChip tone={state.tone} label={state.label} />;
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="AI usage"
        meta={
          <>
            {total === undefined ? '' : `${total} ${noun} in ${shownMonth.label}. `}
            Open a row to change its cap or switch the assistant off. Questions that report an answer are in{' '}
            <Link href="/ai-reports" className="text-primary underline">
              AI reports
            </Link>
            .
          </>
        }
      />
      {list.data?.platform.paused ? (
        <div className="mb-4">
          <InlineAlert tone="warning">
            The assistant is paused for the whole platform. Every question is refused until it is switched
            back on in the server settings.
          </InlineAlert>
        </div>
      ) : null}
      {list.data ? <AiCostCard platform={list.data.platform} /> : null}
      <div role="group" aria-label="AI usage" tabIndex={-1} className="flex flex-col gap-4">
        <FilterBar
          searchLabel="Search Institutions"
          searchPlaceholder="Search by Institution or Society"
          search={controls.search}
          onSearchChange={controls.setSearch}
          filters={[
            {
              key: 'month',
              label: 'This month',
              options: months.slice(1),
              value: month,
              onChange: (value) => {
                setMonth(value);
                controls.resetPage();
              },
            },
            {
              key: 'sort',
              label: 'Most questions first',
              options: SORT_OPTIONS,
              value: sort === 'questionsThisMonth' ? '' : sort,
              onChange: (value) => {
                setSort(value || 'questionsThisMonth');
                controls.resetPage();
              },
            },
          ]}
          countLabel={total === undefined ? '' : `${total} ${noun}`}
        />
        {list.isError ? (
          <LoadFailed
            error={list.error}
            onRetry={() => void list.refetch()}
            list={{ href: '/dashboard', label: 'the dashboard' }}
          />
        ) : (
          <DataTable
            caption="AI usage"
            columns={columns}
            rows={list.data?.items ?? []}
            getRowId={(item) => item.institutionId}
            loading={list.isPending}
            refreshing={list.isPlaceholderData}
            selectedId={editing || undefined}
            onRowOpen={(item) => setEditing(item.institutionId)}
            empty={
              filtered ? (
                <EmptyState
                  title="No Institutions match"
                  description="Clear the search and filters to see all of them."
                />
              ) : (
                <EmptyState
                  title="No Institutions yet"
                  description="An Institution appears here once its Society is active."
                />
              )
            }
            footer={
              list.data ? (
                <Pagination
                  page={controls.page}
                  pageSize={PAGE_SIZE}
                  total={list.data.meta.totalItems}
                  onPageChange={controls.setPage}
                  noun="Institutions"
                />
              ) : undefined
            }
          />
        )}
      </div>
      {row && list.data ? (
        <SettingsEditor
          key={`${row.institutionId}:${row.version}`}
          row={row}
          platform={list.data.platform}
          isThisMonth={(month || currentMonth) === currentMonth}
          onReload={() => void list.refetch()}
          onClose={() => setEditing('')}
        />
      ) : null}
    </>
  );
}

/**
 * How much of the cap is used: the bar, and the figures in words, with the 80% and 100% lines named (PRD 7.15). Under
 * them, what the whole cap would cost; nothing while the assistant is off.
 */
function CapMeter({ row }: { row: AiUsageRow }) {
  const capText = row.effectiveCap === 0 ? 'cap 0' : `of ${formatCount(row.effectiveCap)}`;
  const text = `${row.capUsedPercent}% ${capText}${row.monthlyQuestionCap === null ? ' (default)' : ''}`;
  return (
    <div className="flex min-w-32 flex-col gap-1">
      <span className="text-caption tabular">{text}</span>
      <ProgressBar
        value={Math.min(row.capUsedPercent, 100)}
        label={`${row.institutionName}: cap used`}
        valueText={text}
      />
      <span className="text-caption text-ink-secondary tabular">
        At most{' '}
        {formatMoney(billForQuestions(row.aiEnabled ? row.effectiveCap : 0, row.costPerQuestionInr).total)} a
        month incl. GST
      </span>
    </div>
  );
}

/** The dialog and the write behind it; unmounted when the row's `version` changes, so it never edits stale values. */
function SettingsEditor({
  row,
  platform,
  isThisMonth,
  onReload,
  onClose,
}: {
  row: AiUsageRow;
  platform: AiPlatformInfo;
  isThisMonth: boolean;
  onReload: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const attempt = useGuardedWrite();
  const save = useSetAiSettings(row.institutionId);
  return (
    <AiSettingsDialog
      row={row}
      platform={platform}
      isThisMonth={isThisMonth}
      write={{ pending: save.isPending, error: save.error, onReload, overrides: AI_SETTINGS_ERROR_COPY }}
      onEdit={() => {
        if (save.isError) save.reset();
      }}
      onClose={() => {
        save.reset();
        onClose();
      }}
      onSubmit={(body: AiSettingsBody) =>
        attempt<AiUsageRow>(
          (settled) => save.mutate(body, settled),
          () => {
            onClose();
            toast.success(`Saved the AI settings of ${row.institutionName}`);
          },
        )
      }
    />
  );
}
