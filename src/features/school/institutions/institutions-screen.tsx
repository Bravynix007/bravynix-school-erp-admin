'use client';

import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { EntityAvatar } from '@/components/ui/entity-avatar';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { ROLE } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { boardName } from './board';
import { institutionHref } from './institution-href';
import type { InstitutionSummary } from './types';
import { useInstitutions } from './use-institutions';

/** School setup → Institutions: the ones the signed-in Owner or Admin works in (INS-01). */
export function InstitutionsScreen() {
  return <SetupOnly>{(role) => <InstitutionList owner={role.roleCode === ROLE.societyOwner} />}</SetupOnly>;
}

function InstitutionList({ owner }: { owner: boolean }) {
  const t = useWords();
  const router = useRouter();
  const list = useInstitutions();
  const columns: Column<InstitutionSummary>[] = [
    {
      key: 'name',
      header: t('institutionName'),
      primary: true,
      cell: (row) => (
        <span className="flex items-center gap-3">
          <EntityAvatar name={row.name} imageUrl={row.logoUrl} shape="square" decorative />
          <span className="min-w-0">
            <span className="block font-medium wrap-anywhere">{row.name}</span>
            <Mono className="text-caption text-ink-secondary">{row.code}</Mono>
          </span>
        </span>
      ),
    },
    {
      key: 'place',
      header: t('institutionPlace'),
      cell: (row) => <span className="wrap-anywhere">{row.place ?? '—'}</span>,
    },
    { key: 'board', header: t('institutionBoard'), cell: (row) => boardName(t, row.boardCode) ?? '—' },
  ];
  return (
    <>
      <PageHeader
        title={t('institutionsTitle')}
        actions={
          owner ? <LinkButton href="/school/institutions/new">{t('institutionAdd')}</LinkButton> : undefined
        }
      />
      {list.isPending ? <CardsSkeleton /> : null}
      {list.isError && !list.data ? (
        <ReadFailed error={list.error} onRetry={() => void list.refetch()} />
      ) : null}
      {list.isError && list.data ? <RefreshFailed /> : null}
      {list.data ? (
        <DataTable
          caption={t('institutionsTitle')}
          columns={columns}
          rows={list.data}
          getRowId={(row) => row.id}
          onRowOpen={(row) => router.push(institutionHref(row.id))}
          empty={
            <EmptyState title={t('institutionsEmptyTitle')} description={t('institutionsEmptyMessage')} />
          }
        />
      ) : null}
    </>
  );
}
