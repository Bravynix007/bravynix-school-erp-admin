'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkButton } from '@/components/ui/link-button';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import type { SchoolClass } from '../classes/types';
import { useClasses } from '../classes/use-classes';
import { ReadFailed } from '../read-failed';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
import { OF_CLASS_ERRORS, SECTION_ERRORS } from './errors';
import { SectionDialog } from './section-dialog';
import { sectionTimetableHref } from './sections-href';
import { useDeactivateSection, useSections } from './use-sections';

/** School setup → Classes → the sections of one class (SEC-01 to SEC-04), for Owners and Institution Admins. */
export function SectionsScreen() {
  return (
    <SetupOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress />
        </Suspense>
      )}
    </SetupOnly>
  );
}

function FromAddress() {
  const t = useWords();
  const address = useSearchParams();
  const institutionId = address.get('institution');
  const classId = address.get('class');
  if (!institutionId || !classId) {
    return (
      <>
        <Heading />
        <EmptyState title={t('errorClassNotFound')} />
      </>
    );
  }
  return <OfClass key={classId} institutionId={institutionId} classId={classId} />;
}

/** The title and the way back, with the class's name once it is known. */
function Heading({ name }: { name?: string }) {
  const t = useWords();
  return (
    <PageHeader
      title={t('sectionsTitle')}
      meta={name ? <span className="wrap-anywhere">{name}</span> : undefined}
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[{ label: t('classesTitle'), href: '/school/classes' }, { label: t('sectionsTitle') }]}
        />
      }
    />
  );
}

function OfClass({ institutionId, classId }: { institutionId: string; classId: string }) {
  const t = useWords();
  const classes = useClasses(institutionId);
  const schoolClass = classes.data?.find((one) => one.id === classId);
  if (schoolClass) {
    return (
      <>
        <Heading name={schoolClass.displayName} />
        <div className="flex flex-col gap-4">
          <Sections institutionId={institutionId} schoolClass={schoolClass} />
        </div>
      </>
    );
  }
  return (
    <>
      <Heading />
      {classes.isPending ? (
        <CardsSkeleton />
      ) : classes.isError ? (
        <ReadFailed
          error={classes.error}
          notFound={t('errorInstitutionNotFound')}
          onRetry={() => void classes.refetch()}
        />
      ) : (
        <EmptyState title={t('errorClassNotFound')} />
      )}
    </>
  );
}

function Sections({ institutionId, schoolClass }: { institutionId: string; schoolClass: SchoolClass }) {
  const t = useWords();
  const list = useSections(institutionId, schoolClass.id);
  const deactivate = useDeactivateSection(institutionId);
  return (
    <RecordList
      list={list}
      errors={SECTION_ERRORS}
      readErrors={OF_CLASS_ERRORS}
      caption={t('sectionsTitle')}
      name={{
        header: t('sectionDisplayName'),
        text: (section) => section.displayName,
        below: (section) =>
          section.predefinedSection.name === section.displayName ? null : (
            <span className="text-caption wrap-anywhere text-ink-secondary">
              {section.predefinedSection.name}
            </span>
          ),
      }}
      columns={[
        {
          key: 'capacity',
          header: t('sectionCapacityLabel'),
          cell: (section) => section.capacity ?? t('sectionNoCapacity'),
        },
        {
          key: 'students',
          header: t('studentsTitle'),
          cell: (section) => section.currentStudentCount ?? '—',
        },
      ]}
      empty={{
        title: t('sectionsEmptyTitle'),
        description: t('sectionsEmptyMessage', { name: schoolClass.displayName }),
      }}
      addLabel={t('sectionAdd')}
      editLabel={t('sectionEdit')}
      actions={(section, named) => (
        <LinkButton
          href={sectionTimetableHref(institutionId, schoolClass.id, section.id)}
          variant="secondary"
          size="sm"
          aria-describedby={named['aria-describedby']}
        >
          {t('timetableTitle')}
        </LinkButton>
      )}
      form={(section, onClose) => (
        <SectionDialog
          institutionId={institutionId}
          classId={schoolClass.id}
          section={section}
          taken={new Set(list.data?.map((one) => one.predefinedSection.id))}
          onClose={onClose}
        />
      )}
      deactivation={{
        label: t('sectionDeactivate'),
        title: (section) => t('sectionDeactivateTitle', { name: section.displayName }),
        consequence: t('sectionDeactivateMessage'),
        done: (section) => t('sectionDeactivated', { name: section.displayName }),
        write: deactivate,
      }}
    />
  );
}
