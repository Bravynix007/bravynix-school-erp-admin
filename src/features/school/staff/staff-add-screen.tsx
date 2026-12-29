'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { ReadFailed, retryFailed } from '../read-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { StaffForm } from './staff-form';
import { backToStaffHref } from './staff-href';
import { newStaff } from './staff-values';
import { useStaffFormLists } from './use-staff-form-lists';
import { useAddStaff } from './use-staff';

/** School setup → Teachers / Staff → Add staff (STF-02), for Owners and Institution Admins. */
export function StaffAddScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={t('staffAddTitle')}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[{ label: t('staffTitle'), href: '/school/staff' }, { label: t('staffAddTitle') }]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorInstitutionNotFound')}>
            {(institutionId) => <AddStaff institutionId={institutionId} />}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function AddStaff({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const router = useRouter();
  const back = backToStaffHref(useSearchParams().toString());
  const toast = useSchoolToast();
  const { categories, designations } = useStaffFormLists();
  const save = useAddStaff();
  const oneAtATime = useOneAtATime();

  if (!categories.data || !designations.data) {
    const failed = [categories, designations].find((list) => list.isError);
    return failed ? (
      <ReadFailed error={failed.error} onRetry={() => void retryFailed([categories, designations])} />
    ) : (
      <CardsSkeleton />
    );
  }
  return (
    <StaffForm
      institutionId={institutionId}
      categories={categories.data}
      designations={designations.data}
      saving={save.isPending}
      error={save.error}
      cancelHref={back}
      onSave={(values) =>
        oneAtATime((release) =>
          save.mutate(newStaff(values, institutionId), {
            onSuccess: () => {
              toast(t('staffSaved'));
              router.replace(back);
            },
            onError: release,
          }),
        )
      }
    />
  );
}
