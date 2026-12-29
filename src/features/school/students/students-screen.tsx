'use client';

import { useRouter } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import type { Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useStartingQuery, useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { PAGE_SIZE, PagedTable } from '../paged-table';
import { ReadFailed } from '../read-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { PromoteDialog } from './promote-dialog';
import { importStudentsHref, newStudentHref, studentHref } from './student-href';
import { studentColumns } from './student-columns';
import type { StudentSummary } from './types';
import { useStudentList } from './use-students';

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
  const address = useStartingQuery();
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
  const total = list.data?.meta.totalItems;

  const changeFilter = (change: (value: string) => void) => (value: string) => {
    change(value);
    controls.resetPage();
  };
  const sectionsShown = options.sections.filter(
    (section) => !filter.classId || section.classId === filter.classId,
  );
  const named = (list: { id: string; name: string }[]) =>
    list.map((item) => ({ value: item.id, label: item.name }));
  const columns: Column<StudentSummary>[] = [
    ...studentColumns(t, options.sections),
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
      <PagedTable
        list={list}
        controls={controls}
        caption={t('studentsTitle')}
        columns={columns}
        onOpen={(id) => router.push(studentHref(id))}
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
      />
      {promoting ? <PromoteDialog scope={{ institutionId }} onClose={() => setPromoting(false)} /> : null}
    </>
  );
}
