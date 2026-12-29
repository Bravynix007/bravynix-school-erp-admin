'use client';

import { useRouter } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { useListControls } from '@/lib/hooks/use-list-controls';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { PAGE_SIZE, PagedTable } from '../paged-table';
import { ReadFailed } from '../read-failed';
import { useSectionOptions } from '../section-options';
import { TeacherOnly } from '../setup-only';
import { studentColumns } from '../students/student-columns';
import { useStudentList } from '../students/use-students';
import { classroomStudentHref } from './classroom-href';

/** My students: those in the sections the teacher leads or teaches this year (STU-01). */
export function ClassroomScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {(role) => (
        <>
          <PageHeader title={t('classroomTitle')} meta={t('classroomDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => (
              // `useSearchParams` needs a Suspense boundary in a static export.
              <Suspense fallback={<CardsSkeleton />}>
                <Classroom institutionId={institution.id} />
              </Suspense>
            )}
          </InstitutionScope>
        </>
      )}
    </TeacherOnly>
  );
}

function Classroom({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const controls = useListControls('name');
  // The rows name the sections the teacher has.
  const options = useSectionOptions(institutionId);
  const list = useStudentList({
    institutionId,
    page: controls.page,
    limit: PAGE_SIZE,
    q: controls.q,
    academicYearId: '',
    classId: '',
    sectionId: '',
  });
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
  return (
    <>
      <FilterBar
        searchLabel={t('classroomSearchHint')}
        searchPlaceholder={t('classroomSearchHint')}
        search={controls.search}
        onSearchChange={controls.setSearch}
        filters={[]}
        countLabel={total === undefined ? '' : t('feesStudentCount', { count: total })}
      />
      {options.error ? <ReadFailed error={options.error} onRetry={options.retry} /> : null}
      <PagedTable
        list={list}
        controls={controls}
        caption={t('classroomTitle')}
        columns={studentColumns(t, options.sections)}
        onOpen={(id) => router.push(classroomStudentHref(id))}
        empty={
          searched ? (
            <EmptyState
              title={t('studentsNoMatchTitle', { query: searched })}
              description={t('classroomNoMatchMessage')}
            />
          ) : (
            <EmptyState title={t('classroomEmptyTitle')} description={t('classroomEmptyMessage')} />
          )
        }
      />
    </>
  );
}
