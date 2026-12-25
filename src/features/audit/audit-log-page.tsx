'use client';

import { IconX } from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { FilterBar } from '@/components/ui/filter-bar';
import { Mono } from '@/components/ui/mono';
import { StatusChip } from '@/components/ui/status-chip';
import { TextField } from '@/components/ui/text-field';
import { useInstitution } from '@/features/institutions/use-institutions';
import { DeletionStatus, type SocietySummary } from '@/features/societies/types';
import { useSocietyList } from '@/features/societies/use-societies';
import { ApiError } from '@/lib/api/api-error';
import { apiErrorMessage } from '@/lib/api/error-copy';
import { formatInstantSeconds, todayIst } from '@/lib/format/date';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { AuditSheet } from './audit-sheet';
import {
  actionText,
  isActionCode,
  OUTCOMES,
  RANGE_OPTIONS,
  rangeDays,
  roleName,
  ROLE_OPTIONS,
  type DateRange,
} from './audit-text';
import type { AuditEntry } from './types';
import { useAuditLog } from './use-audit';

const PAGE_SIZE = 50;
const SOCIETIES = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const AUDIT_ERROR_COPY: Record<string, string> = {
  CURSOR_INVALID: 'The log changed while you were reading it. Try again to start from the newest entry.',
  INVALID_VALUE: 'The last day cannot be before the first day.',
};

const isDeleted = (society: SocietySummary) => society.deletionStatus === DeletionStatus.Deleted;

/**
 * The Societies the log can name: those there are, then those whose data was deleted, whose own deletion stays in the
 * log. PLT-02 lists the two apart.
 */
function useLoggedSocieties(): SocietySummary[] {
  const query = { page: 1, limit: SOCIETIES, sort: 'name', q: '' };
  const kept = useSocietyList({ ...query, status: '' });
  const deleted = useSocietyList({ ...query, status: 'deleted' });
  return useMemo(
    () => [...(kept.data?.items ?? []), ...(deleted.data?.items ?? [])],
    [kept.data, deleted.data],
  );
}

/**
 * PLT-37: every change of every Society and the platform's own, newest first (PRD 7.16, 9.6). Filters are in the
 * URL, so a refresh or a shared link shows the same log. A person, Society or Institution is chosen from an entry,
 * because the API narrows by their IDs and the entry is where the console knows them.
 */
export function AuditLogPage() {
  const controls = useListControls('-createdAt');
  const [societyId, setSocietyId] = useUrlState('society', '');
  const [institutionId, setInstitutionId] = useUrlState('institution', '');
  const [actorId, setActorId] = useUrlState('person', '');
  const [role, setRole] = useUrlState('role', '', (value) => ROLE_OPTIONS.some((o) => o.value === value));
  const [range, setRange] = useUrlState('range', '', (value) =>
    RANGE_OPTIONS.some((option) => option.value === value),
  );
  const [from, setFrom] = useUrlState('from', '', (value) => DAY.test(value));
  const [to, setTo] = useUrlState('to', '', (value) => DAY.test(value));
  const [open, setOpen] = useState<string | null>(null);
  const [personName, setPersonName] = useState<string | null>(null);

  const societies = useLoggedSocieties();
  const societiesById = useMemo(
    () => new Map(societies.map((society) => [society.id, society])),
    [societies],
  );

  const q = controls.q.trim().toLowerCase();
  const action = isActionCode(q) ? q : undefined;
  const days = rangeDays(range as DateRange | '', todayIst(), { from, to });
  const backwards =
    range === 'custom' && days.from !== undefined && days.to !== undefined && days.to < days.from;
  const query = {
    ...(societyId ? { societyId } : {}),
    ...(institutionId ? { institutionId } : {}),
    ...(actorId ? { actorId } : {}),
    ...(role ? { actorRoleCode: Number(role) } : {}),
    ...(action ? { action } : {}),
    ...(backwards ? {} : days),
    limit: PAGE_SIZE,
  };
  const list = useAuditLog(query);
  const entries = list.data?.pages.flatMap((page) => page.items) ?? [];
  const opened = entries.find((entry) => entry.id === open) ?? null;

  const filtered = Object.keys(query).length > 1 || controls.q !== '';
  const count =
    list.data === undefined
      ? ''
      : `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}${list.hasNextPage ? ' so far' : ''}`;

  const columns: Column<AuditEntry>[] = [
    {
      key: 'createdAt',
      header: 'Time',
      primary: true,
      cell: (row) => <span className="tabular">{formatInstantSeconds(row.createdAt)}</span>,
    },
    {
      key: 'actor',
      header: 'Person',
      cell: (row) => (
        <>
          {row.actor.userId ? (
            <button
              type="button"
              onClick={() => {
                setPersonName(row.actor.displayName);
                setActorId(row.actor.userId ?? '');
                controls.resetPage();
              }}
              title="Show only what this person did"
              className="flex min-h-6 items-center text-left font-medium text-primary hover:underline"
            >
              {row.actor.displayName ?? 'Unnamed'}
            </button>
          ) : (
            <span className="font-medium">{row.actor.displayName ?? 'System'}</span>
          )}
          <span className="block text-caption text-ink-secondary">
            {roleName(row.actor.roleCode) ?? 'Background job'}
            {row.actor.viaSupportAccess ? ' · Support session' : ''}
          </span>
        </>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <>
          {actionText(row.action)}
          <Mono className="block text-caption text-ink-secondary">{row.action}</Mono>
        </>
      ),
    },
    {
      key: 'society',
      header: 'Society',
      cell: (row) =>
        row.societyId ? (
          (societiesById.get(row.societyId)?.name ?? '…')
        ) : (
          <span className="text-ink-secondary">The platform</span>
        ),
    },
    {
      key: 'outcome',
      header: 'Outcome',
      cell: (row) =>
        row.outcome === 1 ? null : (
          <StatusChip tone={OUTCOMES[row.outcome].tone} label={OUTCOMES[row.outcome].label} />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Audit log"
        meta="Every change, newest first. Open an entry to see what it changed."
      />
      <div role="group" aria-label="Audit log" className="flex flex-col gap-4">
        <FilterBar
          searchLabel="Search by action"
          searchPlaceholder="Action, such as owner.add"
          search={controls.search}
          onSearchChange={controls.setSearch}
          filters={[
            {
              key: 'society',
              label: 'Society',
              options: societies.map((society) => ({
                value: society.id,
                label: isDeleted(society) ? `${society.name} (deleted)` : society.name,
              })),
              value: societyId,
              onChange: setSocietyId,
            },
            { key: 'role', label: 'Who', options: ROLE_OPTIONS, value: role, onChange: setRole },
            {
              key: 'range',
              label: 'Dates',
              options: RANGE_OPTIONS,
              value: range,
              onChange: setRange,
            },
          ]}
          countLabel={count}
        />
        {q !== '' && action === undefined ? (
          <p className="text-caption text-ink-secondary">
            The log narrows by a whole action such as <Mono>owner.add</Mono>; keep typing.
          </p>
        ) : null}
        {range === 'custom' ? (
          <div className="flex flex-wrap items-start gap-3">
            <TextField
              label="From"
              type="date"
              max={todayIst()}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
            <TextField
              label="To"
              type="date"
              max={todayIst()}
              value={to}
              onChange={(event) => setTo(event.target.value)}
              error={backwards ? 'The last day cannot be before the first day.' : undefined}
            />
          </div>
        ) : null}
        <Pinned
          actorId={actorId}
          personName={
            personName ?? entries.find((entry) => entry.actor.userId === actorId)?.actor.displayName
          }
          institutionId={institutionId}
          onClearPerson={() => {
            setActorId('');
            setPersonName(null);
          }}
          onClearInstitution={() => setInstitutionId('')}
        />
        {list.isError && !list.data ? (
          <LoadFailed
            error={list.error}
            onRetry={() => void list.refetch()}
            list={{ href: '/dashboard', label: 'the dashboard' }}
          />
        ) : (
          <DataTable
            caption="Audit log"
            dense
            columns={columns}
            rows={entries}
            getRowId={(row) => row.id}
            loading={list.isPending}
            refreshing={list.isFetching && !list.isFetchingNextPage && !list.isPending}
            selectedId={open ?? undefined}
            onRowOpen={(row) => setOpen(row.id)}
            empty={
              filtered ? (
                <EmptyState title="No entries match" description="Clear the filters to see the whole log." />
              ) : (
                <EmptyState
                  title="Nothing logged yet"
                  description="Entries appear here as people use the ERP."
                />
              )
            }
            footer={
              <div className="flex flex-col items-center gap-3 p-4">
                {list.isFetchNextPageError ? (
                  <ErrorBanner
                    message={apiErrorMessage(list.error, AUDIT_ERROR_COPY)}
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
                ) : entries.length > 0 ? (
                  <p className="text-caption text-ink-secondary">That is the whole log for these filters.</p>
                ) : null}
              </div>
            }
          />
        )}
      </div>
      {opened ? (
        <AuditSheet
          entry={opened}
          society={opened.societyId ? (societiesById.get(opened.societyId) ?? null) : null}
          narrow={{
            person: (entry) => {
              setPersonName(entry.actor.displayName);
              setActorId(entry.actor.userId ?? '');
            },
            society: (entry) => setSocietyId(entry.societyId ?? ''),
            institution: (entry) => setInstitutionId(entry.institutionId ?? ''),
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

/** The person and the Institution the log is narrowed to, each removable (DESIGN.md 9). */
function Pinned({
  actorId,
  personName,
  institutionId,
  onClearPerson,
  onClearInstitution,
}: {
  actorId: string;
  personName: string | null | undefined;
  institutionId: string;
  onClearPerson: () => void;
  onClearInstitution: () => void;
}) {
  const institution = useInstitution(institutionId || null);
  if (!actorId && !institutionId) return null;
  const chips = [
    ...(actorId
      ? [{ key: 'person', text: `Person: ${personName ?? 'chosen person'}`, clear: onClearPerson }]
      : []),
    ...(institutionId
      ? [
          {
            key: 'institution',
            text: `Institution: ${institution.data?.name ?? 'chosen Institution'}`,
            clear: onClearInstitution,
          },
        ]
      : []),
  ];
  return (
    <ul aria-label="Narrowed to" className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button
            type="button"
            onClick={chip.clear}
            aria-label={`Remove filter ${chip.text}`}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-primary-tint px-3 text-caption font-medium text-primary hover:brightness-95"
          >
            {chip.text}
            <IconX size={12} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
