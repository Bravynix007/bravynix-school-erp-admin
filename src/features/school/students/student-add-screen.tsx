'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { fullName } from '../display-name';
import { useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { STUDENT_WARNINGS } from './errors';
import { StudentForm } from './student-form';
import { backToStudentsHref } from './student-href';
import { newStudent } from './student-values';
import { useAddStudent } from './use-students';

/** School setup → Students → Add student (STU-02), for Owners and Institution Admins. */
export function StudentAddScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={t('studentsAddTitle')}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[
                  { label: t('studentsTitle'), href: '/school/students' },
                  { label: t('studentsAddTitle') },
                ]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorInstitutionNotFound')}>
            {(institutionId) => <AddStudent institutionId={institutionId} />}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function AddStudent({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const back = backToStudentsHref(useSearchParams().toString());
  const toast = useSchoolToast();
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const gone = useInstitutionGone(years.error);
  const save = useAddStudent();
  const oneAtATime = useOneAtATime();

  // Once shown, the form stays with what is typed in it, though the last section be deactivated meanwhile.
  const places = options.ready && (years.data?.length ?? 0) > 0 && options.sections.length > 0;
  const [shown, setShown] = useState(false);
  if (places && !shown) setShown(true);

  const error = gone ? years.error : (options.error ?? (years.data ? null : years.error));
  if (error) {
    return (
      <ReadFailed
        error={error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => {
          void years.refetch();
          options.retry();
        }}
      />
    );
  }
  if (!years.data || !options.ready) return <CardsSkeleton />;
  if (!places && !shown) {
    return <EmptyState title={t('studentFormNoPlacesTitle')} description={t('studentFormNoPlacesMessage')} />;
  }
  return (
    <StudentForm
      institutionId={institutionId}
      placements={{
        years: years.data,
        classes: options.classes,
        sections: options.sections,
        yearId: (years.data.find((year) => year.isCurrent) ?? years.data[0])?.id ?? '',
      }}
      saving={save.isPending}
      error={save.error}
      cancelHref={back}
      onSave={(values) =>
        oneAtATime((release) =>
          save.mutate(newStudent(values, institutionId), {
            onSuccess: ({ student, warnings }) => {
              const looks = warnings.flatMap((code) => {
                const word = STUDENT_WARNINGS[code];
                return word ? [t(word as 'errorGeneric')] : [];
              });
              toast([t('studentAdded', { name: fullName(student) }), ...looks].join(' '));
              router.replace(back);
            },
            onError: release,
          }),
        )
      }
    />
  );
}
