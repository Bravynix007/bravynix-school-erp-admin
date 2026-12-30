'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed, retryFailed } from '../read-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { backToFeesHref } from './fee-href';
import { categoriesOf, instalmentsOf, startValues, type FeeFormValues } from './form-values';
import { StructureForm } from './structure-form';
import { APPLY_TO } from './types';
import { useSaveStructure } from './use-fees';

/** Manage Fees → Add Fees (FEE-02), for Owners and Institution Admins. */
export function StructureAddScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={t('feesFormAddTitle')}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[{ label: t('feesTitle'), href: '/school/fees' }, { label: t('feesFormAddTitle') }]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorInstitutionNotFound')}>
            {(institutionId) => <AddStructure institutionId={institutionId} />}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function AddStructure({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const search = useSearchParams();
  const back = backToFeesHref(search.toString());
  const toast = useSchoolToast();
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const gone = useInstitutionGone(years.error);
  const save = useSaveStructure(institutionId);
  const oneAtATime = useOneAtATime();
  // What Try again reads takes its button away with it.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const framed = (body: ReactNode) => (
    <div ref={box} tabIndex={-1} className="rounded-md">
      {body}
    </div>
  );

  const error = gone ? years.error : (options.error ?? (years.data ? null : years.error));
  if (error) {
    return framed(
      <ReadFailed
        error={error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void Promise.all([retryFailed([years]), options.retry()]).then(rescue)}
      />,
    );
  }
  if (!years.data || !options.ready) return framed(<CardsSkeleton />);

  // The form starts on what the list was narrowed to, else on the current year.
  const asked = (key: string, list: { id: string }[]) =>
    list.find((one) => one.id === search.get(key))?.id ?? '';
  const start = startValues({
    academicYearId:
      asked('year', years.data) || (years.data.find((year) => year.isCurrent) ?? years.data[0])?.id || '',
    classId: asked('class', options.classes),
    sectionId: asked('section', options.sections),
  });

  const add = (values: FeeFormValues) =>
    oneAtATime((release) =>
      save.mutate(
        {
          body: {
            institutionId,
            academicYearId: values.academicYearId,
            classId: values.classId,
            applyTo: values.applyTo,
            ...(values.applyTo === APPLY_TO.wholeSection ? { sectionId: values.sectionId } : {}),
            categories: categoriesOf(values),
            instalments: instalmentsOf(values),
          },
        },
        {
          onSuccess: () => {
            toast(t('feesAdded'));
            router.replace(back);
          },
          onError: release,
        },
      ),
    );

  return framed(
    <StructureForm
      start={start}
      years={years.data}
      options={options}
      saving={save.isPending}
      error={save.error}
      cancelHref={back}
      onSave={add}
    />,
  );
}
