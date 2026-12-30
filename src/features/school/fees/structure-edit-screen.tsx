'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import type { AcademicYear } from '../academic-years/types';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { EditRecord } from '../edit-record';
import { ReadFailed } from '../read-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { backToFeesHref } from './fee-href';
import { categoriesOf, instalmentsOf, startValues, type FeeFormValues } from './form-values';
import { StructureForm } from './structure-form';
import type { FeeStructure } from './types';
import { useFeeStructure, useSaveStructure } from './use-fees';

/** Manage Fees → Edit on the Fees Breakdown card (FEE-03, FEE-04), for Owners and Institution Admins. */
export function StructureEditScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={t('feesFormEditTitle')}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[{ label: t('feesTitle'), href: '/school/fees' }, { label: t('feesFormEditTitle') }]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorFeeNotFound')}>
            {(institutionId) => (
              <ChosenRecord notFound={t('errorFeeNotFound')}>
                {(id) => <EditById institutionId={institutionId} id={id} />}
              </ChosenRecord>
            )}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function EditById({ institutionId, id }: { institutionId: string; id: string }) {
  const t = useWords();
  const query = useFeeStructure(institutionId, id);
  const { form, ...edit } = useEditRead(query);
  const years = useAcademicYears(institutionId);
  return (
    <EditRecord query={query} formRef={form} edit={edit} lists={[years]} notFound={t('errorFeeNotFound')}>
      {(structure, reload) => <EditForm structure={structure} years={years.data!} onReload={reload} />}
    </EditRecord>
  );
}

function EditForm({
  structure,
  years,
  onReload,
}: {
  structure: FeeStructure;
  years: AcademicYear[];
  onReload: () => Promise<void>;
}) {
  const t = useWords();
  const router = useRouter();
  const back = backToFeesHref(useSearchParams().toString());
  const toast = useSchoolToast();
  const options = useSectionOptions(structure.institutionId);
  const save = useSaveStructure(structure.institutionId);
  const oneAtATime = useOneAtATime();
  // What the form started from. Its version goes with the save, so a change made meanwhile is not written over.
  const [start] = useState(structure);
  // What Try again reads takes its button away with it.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const framed = (body: ReactNode) => (
    <div ref={box} tabIndex={-1} className="rounded-md">
      {body}
    </div>
  );

  if (!options.ready) {
    return framed(
      options.error ? (
        <ReadFailed error={options.error} onRetry={() => void options.retry().then(rescue)} />
      ) : (
        <CardsSkeleton />
      ),
    );
  }
  // A section's name already says its class.
  const place =
    options.sections.find((section) => section.id === start.sectionId)?.name ??
    options.classes.find((choice) => choice.id === start.classId)?.name;

  const change = (values: FeeFormValues, confirmed: boolean) =>
    oneAtATime((release) =>
      save.mutate(
        {
          id: start.id,
          change: {
            version: start.version,
            categories: categoriesOf(values),
            instalments: instalmentsOf(values),
            ...(confirmed ? { confirmAffectsPaidAccounts: true as const } : {}),
          },
        },
        {
          onSuccess: () => {
            toast(t('feesUpdated'));
            router.replace(back);
          },
          onError: release,
        },
      ),
    );

  return framed(
    <StructureForm
      start={startValues(start)}
      scopeName={[years.find((year) => year.id === start.academicYearId)?.name, place]
        .filter(Boolean)
        .join(' · ')}
      years={years}
      options={options}
      saving={save.isPending}
      error={save.error}
      cancelHref={back}
      onSave={change}
      onReload={() => void onReload()}
    />,
  );
}
