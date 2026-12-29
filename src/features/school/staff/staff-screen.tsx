'use client';

import { useRouter } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import type { Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useStartingQuery } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { PAGE_SIZE, PagedTable } from '../paged-table';
import { PersonNameCell } from '../person-name-cell';
import { ReadFailed } from '../read-failed';
import { SetupOnly } from '../setup-only';
import { importStaffHref, newStaffHref, staffMemberHref } from './staff-href';
import type { StaffSummary } from './types';
import { useStaffList } from './use-staff';
import { useStaffNames } from './use-staff-names';

/** School setup → Teachers / Staff (STF-01), for Owners and Institution Admins. */
export function StaffScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('staffTitle')} meta={t('staffDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => (
              // `useSearchParams` needs a Suspense boundary in a static export.
              <Suspense fallback={<CardsSkeleton />}>
                <Staff institutionId={institution.id} />
              </Suspense>
            )}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function Staff({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const address = useStartingQuery();
  const controls = useListControls('name');
  const names = useStaffNames();
  const list = useStaffList({ institutionId, page: controls.page, limit: PAGE_SIZE, q: controls.q });
  const gone = useInstitutionGone(list.error);
  const total = list.data?.meta.totalItems;

  if (gone) {
    return (
      <ReadFailed
        error={list.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void list.refetch()}
      />
    );
  }

  const searched = controls.q.trim().length >= 2 ? controls.q.trim() : '';
  const text = (value: string | null) => <span className="wrap-anywhere">{value ?? '—'}</span>;
  const columns: Column<StaffSummary>[] = [
    {
      key: 'name',
      header: t('staffContactName'),
      primary: true,
      cell: (member) => (
        <PersonNameCell
          name={fullName(member)}
          photoFileId={member.photoFileId}
          blocked={member.isBlocked ? t('staffBlocked') : null}
        />
      ),
    },
    {
      key: 'code',
      header: t('staffEmployeeId'),
      cell: (member) =>
        member.employeeCode ? <Mono className="wrap-anywhere">{member.employeeCode}</Mono> : '—',
    },
    {
      key: 'designation',
      header: t('staffDesignation'),
      cell: (member) => text(names.designation(member.designationId)),
    },
    {
      key: 'category',
      header: t('staffCategory'),
      cell: (member) => text(names.category(member.classCategoryId)),
    },
  ];
  return (
    <>
      {list.data ? (
        <div className="flex flex-wrap gap-2">
          <LinkButton href={newStaffHref(institutionId, address.toString())}>{t('staffAddTitle')}</LinkButton>
          <LinkButton variant="secondary" href={importStaffHref(institutionId, address.toString())}>
            {t('importFromFile')}
          </LinkButton>
        </div>
      ) : null}
      <FilterBar
        searchLabel={t('staffSearchHint')}
        searchPlaceholder={t('staffSearchHint')}
        search={controls.search}
        onSearchChange={controls.setSearch}
        filters={[]}
        countLabel={total === undefined ? '' : t('webStaffCount', { count: total })}
      />
      <PagedTable
        list={list}
        controls={controls}
        caption={t('staffTitle')}
        columns={columns}
        onOpen={(id) => router.push(staffMemberHref(id))}
        empty={
          searched ? (
            <EmptyState
              title={t('staffNoMatchTitle', { query: searched })}
              description={t('staffNoMatchMessage')}
            />
          ) : (
            <EmptyState title={t('staffEmptyTitle')} description={t('staffEmptyMessage')} />
          )
        }
      />
    </>
  );
}
