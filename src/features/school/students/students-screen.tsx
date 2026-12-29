'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { Pagination } from '@/components/ui/pagination';
import { StatusChip } from '@/components/ui/status-chip';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { fullName } from '../display-name';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { PromoteDialog } from './promote-dialog';
import { importStudentsHref, newStudentHref, studentHref } from './student-href';
import type { StudentSummary } from './types';
import { useStudentList } from './use-students';

const PAGE_SIZE = 20;

/** School setup → Students (STU-01), for Owners and Institution Admins. */
export function StudentsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('studentsTitle')} meta={t('studentsDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => (
              // `useSearchParams` needs a Suspense boundary in a static export.
              <Suspense fallback={<CardsSkeleton />}>
                <Students institutionId={institution.id} />
              </Suspense>
            )}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

/** The one the address names, while it is still offered; a list not read yet offers it for the moment. */
function offered(id: string, list: { id: string }[] | undefined): string {
  return list && !list.some((item) => item.id === id) ? '' : id;
}

function Students({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const address = useSearchParams();
  const controls = useListControls('name');
  const [yearChosen, setYear] = useUrlState('year', '');
  const [classChosen, setClass] = useUrlState('class', '');
  const [sectionChosen, setSection] = useUrlState('section', '');
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const filter = {
    academicYearId: offered(yearChosen, years.data),
    classId: offered(classChosen, options.ready ? options.classes : undefined),
    sectionId: offered(sectionChosen, options.ready ? options.sections : undefined),
  };
  const list = useStudentList({
    institutionId,
    page: controls.page,
    limit: PAGE_SIZE,
    q: controls.q,
    ...filter,
  });
  const gone = useInstitutionGone(list.error);
  const [promoting, setPromoting] = useState(false);
  // A page that cannot be read takes the table and its pager away, and with them the keyboard: it goes to what
  // says why.
  const failure = useRef<HTMLDivElement>(null);
  const failed = list.isError && !list.data;
  useEffect(() => {
    if (failed && document.activeElement === document.body) failure.current?.focus();
  }, [failed]);

  const total = list.data?.meta.totalItems;
  // A page that no longer exists, such as after students left, gives the last one there is.
  const beyond = list.data !== undefined && list.data.items.length === 0 && controls.page > 1;
  const { setPage } = controls;
  useEffect(() => {
    if (beyond) setPage(Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE)));
  }, [beyond, total, setPage]);

  const changeFilter = (change: (value: string) => void) => (value: string) => {
    change(value);
    controls.resetPage();
  };
  const sectionsShown = options.sections.filter(
    (section) => !filter.classId || section.classId === filter.classId,
  );
  const named = (list: { id: string; name: string }[]) =>
    list.map((item) => ({ value: item.id, label: item.name }));
  const placeName = (sectionId: string) => options.sections.find((section) => section.id === sectionId)?.name;

  const columns: Column<StudentSummary>[] = [
    {
      key: 'name',
      header: t('studentProfileTitle'),
      primary: true,
      cell: (student) => (
        <span className="flex min-w-0 items-center gap-3 max-md:justify-end">
          <PersonAvatar name={fullName(student)} photoFileId={student.photoFileId} />
          <span className="flex min-w-0 flex-wrap items-center gap-2 max-md:justify-end">
            <span className="font-medium wrap-anywhere">{fullName(student)}</span>
            {student.isBlocked ? <StatusChip tone="error" label={t('studentsBlocked')} /> : null}
          </span>
        </span>
      ),
    },
    {
      key: 'place',
      header: t('studentFormPlacement'),
      // Nothing for a section that is no longer offered.
      cell: (student) => (
        <span className="wrap-anywhere">{placeName(student.placement.sectionId) ?? '—'}</span>
      ),
    },
    {
      key: 'roll',
      header: t('studentRollNumber'),
      cell: (student) => <Mono className="wrap-anywhere">{student.placement.rollNumber}</Mono>,
    },
    {
      key: 'admission',
      header: t('studentAdmissionNo'),
      cell: (student) =>
        student.admissionNo ? <Mono className="wrap-anywhere">{student.admissionNo}</Mono> : '—',
    },
  ];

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
  const filtered = Object.values(filter).some((value) => value !== '');
  return (
    <>
      {list.data ? (
        <div className="flex flex-wrap gap-2">
          <LinkButton href={newStudentHref(institutionId, address.toString())}>
            {t('studentsAddTitle')}
          </LinkButton>
          <LinkButton variant="secondary" href={importStudentsHref(institutionId, address.toString())}>
            {t('importFromFile')}
          </LinkButton>
          <Button variant="secondary" onClick={() => setPromoting(true)}>
            {t('studentsPromoteClass')}
          </Button>
        </div>
      ) : null}
      <FilterBar
        searchLabel={t('studentsSearchHint')}
        searchPlaceholder={t('studentsSearchHint')}
        search={controls.search}
        onSearchChange={controls.setSearch}
        filters={[
          {
            key: 'year',
            label: t('studentsFilterYear'),
            options: named(years.data ?? []),
            value: filter.academicYearId,
            onChange: changeFilter(setYear),
          },
          {
            key: 'class',
            label: t('studentsFilterClass'),
            options: named(options.classes),
            value: filter.classId,
            onChange: changeFilter((value) => {
              setClass(value);
              // A section of another class does not belong to the class chosen.
              if (!options.sections.some((s) => s.id === filter.sectionId && s.classId === value)) {
                setSection('');
              }
            }),
          },
          {
            key: 'section',
            label: t('studentsFilterSection'),
            options: named(sectionsShown),
            value: filter.sectionId,
            onChange: changeFilter((value) => {
              setSection(value);
              // Choosing a section also says its class, so the two never disagree.
              const of = options.sections.find((s) => s.id === value);
              if (of) setClass(of.classId);
            }),
          },
        ]}
        countLabel={total === undefined ? '' : t('feesStudentCount', { count: total })}
        labels={{
          clear: t('studentsFiltersClear'),
          applied: t('webAppliedFilters'),
          remove: (name, value) => t('webRemoveFilter', { filter: name, value }),
        }}
      />
      {(years.isError && !years.data) || options.error ? (
        <ReadFailed
          error={options.error ?? years.error}
          onRetry={() => {
            if (years.isError) void years.refetch();
            options.retry();
          }}
        />
      ) : null}
      {list.isPending ? <CardsSkeleton /> : null}
      {failed ? (
        <div ref={failure} tabIndex={-1} className="rounded-md">
          <ReadFailed error={list.error} onRetry={() => void list.refetch()} />
        </div>
      ) : null}
      {list.data ? (
        <>
          {list.isError ? <RefreshFailed /> : null}
          <DataTable
            caption={t('studentsTitle')}
            columns={columns}
            rows={list.data.items}
            getRowId={(student) => student.id}
            onRowOpen={(student) => router.push(studentHref(student.id))}
            refreshing={list.isPlaceholderData}
            refreshingLabel={t('loading')}
            empty={
              searched ? (
                <EmptyState
                  title={t('studentsNoMatchTitle', { query: searched })}
                  description={t('studentsNoMatchMessage')}
                />
              ) : filtered ? (
                <EmptyState
                  title={t('studentsNoFilterMatchTitle')}
                  description={t('studentsNoFilterMatchMessage')}
                />
              ) : (
                <EmptyState title={t('studentsEmptyTitle')} description={t('studentsEmptyMessage')} />
              )
            }
            footer={
              <Pagination
                page={controls.page}
                pageSize={PAGE_SIZE}
                total={list.data.meta.totalItems}
                onPageChange={controls.setPage}
                labels={{
                  nav: t('webPages'),
                  range: (from, to, count) => t('webShownRange', { from, to, total: count }),
                  previous: t('webPreviousPage'),
                  next: t('webNextPage'),
                  page: (page, pages) => t('webPageOf', { page, total: pages }),
                }}
              />
            }
          />
        </>
      ) : null}
      {promoting ? <PromoteDialog scope={{ institutionId }} onClose={() => setPromoting(false)} /> : null}
    </>
  );
}
