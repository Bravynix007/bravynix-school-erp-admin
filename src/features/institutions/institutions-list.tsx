'use client';

import { EntityAvatar } from '@/components/ui/entity-avatar';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { TenantStatusChip } from '@/components/shell/tenant-status-chip';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { Mono } from '@/components/ui/mono';
import { Pagination } from '@/components/ui/pagination';
import { BlockedSectionChips } from '@/features/blocks/blocked-section-chips';
import { SectionBlockButton } from '@/features/blocks/section-block-button';
import { INSTITUTION_SECTIONS } from '@/features/blocks/section-copy';
import { societyWorkspaceHref } from '@/features/societies/societies-list';
import { formatStamp } from '@/lib/format/date';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { HeadCountLine, headCountColumns } from './head-count-columns';
import { institutionWorkspaceHref } from './institution-workspace';
import type { InstitutionSummary } from './types';
import { useInstitutionList } from './use-institutions';

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const BLOCKED_OPTIONS = [
  { value: 'blocked', label: 'Has a blocked section' },
  { value: 'open', label: 'Nothing blocked' },
];

/**
 * PLT-19: the Institutions of every Society, with their blocked sections and the buttons to block or unblock
 * them. Super Admin reads Institutions here; the Owners of a Society add, edit and deactivate them (API design 10.4c).
 */
export function InstitutionsList() {
  const router = useRouter();
  const controls = useListControls('name');
  // Where focus goes when the row of a button the operator used leaves a filtered list (DESIGN.md 15).
  const region = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useUrlState('status', '', (value) =>
    STATUS_OPTIONS.some((option) => option.value === value),
  );
  const [blocked, setBlocked] = useUrlState('blocked', '', (value) =>
    BLOCKED_OPTIONS.some((option) => option.value === value),
  );
  const list = useInstitutionList({
    page: controls.page,
    limit: PAGE_SIZE,
    sort: controls.sortParam,
    q: controls.q,
    status,
    blocked,
  });

  const columns: Column<InstitutionSummary>[] = [
    {
      key: 'name',
      header: 'Institution',
      sortable: true,
      primary: true,
      cell: (row) => (
        <span className="flex items-center gap-3">
          <EntityAvatar name={row.name} imageUrl={row.logoUrl} shape="square" decorative />
          <span className="min-w-0">
            <span className="block min-w-28 font-medium wrap-anywhere">{row.name}</span>
            <Mono className="text-caption text-ink-secondary">{row.code}</Mono>
            <HeadCountLine counts={row} />
          </span>
        </span>
      ),
    },
    {
      key: 'society',
      header: 'Society',
      cell: (row) => (
        <Link href={societyWorkspaceHref(row.societyId)} className="text-primary hover:underline">
          {row.societyName}
        </Link>
      ),
    },
    // Below xl the Access buttons need the width: the figures go under the name, and Updated is left to wide screens.
    ...headCountColumns<InstitutionSummary>(true),
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          <TenantStatusChip record={row} />
          <BlockedSectionChips sections={row.blockedSections} />
        </span>
      ),
    },
    {
      key: 'updated',
      header: 'Updated',
      wideOnly: true,
      cell: (row) => (
        <span className="text-caption text-ink-secondary tabular">
          {formatStamp(row.updatedBy, row.updatedAt)}
        </span>
      ),
    },
    {
      key: 'access',
      header: 'Access',
      cell: (row) => (
        <span className="flex flex-wrap gap-2">
          {INSTITUTION_SECTIONS.map((section) => (
            <SectionBlockButton
              key={section}
              target={{ section, societyId: row.societyId, institutionId: row.id }}
              name={row.name}
              blocked={row.blockedSections.includes(section)}
              canBlock={row.status === 1}
              onTriggerGone={() => region.current?.focus()}
            />
          ))}
        </span>
      ),
    },
  ];

  const total = list.data?.meta.totalItems;
  const noun = total === 1 ? 'Institution' : 'Institutions';
  const filtered = controls.q !== '' || status !== '' || blocked !== '';

  return (
    <>
      <PageHeader title="Institutions" meta={total === undefined ? undefined : `${total} ${noun}`} />
      <div ref={region} role="group" aria-label="Institutions" tabIndex={-1} className="flex flex-col gap-4">
        <FilterBar
          searchLabel="Search Institutions"
          searchPlaceholder="Search by name or code"
          search={controls.search}
          onSearchChange={controls.setSearch}
          filters={[
            {
              key: 'status',
              label: 'Status',
              options: STATUS_OPTIONS,
              value: status,
              onChange: (value) => {
                setStatus(value);
                controls.resetPage();
              },
            },
            {
              key: 'blocked',
              label: 'Access',
              options: BLOCKED_OPTIONS,
              value: blocked,
              onChange: (value) => {
                setBlocked(value);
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
            caption="Institutions"
            columns={columns}
            rows={list.data?.items ?? []}
            getRowId={(row) => row.id}
            loading={list.isPending}
            refreshing={list.isPlaceholderData}
            sort={controls.sort}
            onSort={controls.toggleSort}
            onRowOpen={(row) => router.push(institutionWorkspaceHref(row.id))}
            empty={
              filtered ? (
                <EmptyState
                  title="No Institutions match"
                  description="Clear the search and filters to see all of them."
                />
              ) : (
                <EmptyState
                  title="No Institutions yet"
                  description="The Owners of a Society add its Institutions."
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
    </>
  );
}
