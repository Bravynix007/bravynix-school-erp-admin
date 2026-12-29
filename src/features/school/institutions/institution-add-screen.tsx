'use client';

import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { useMasterEntries } from '../masters/use-masters';
import { ReadFailed } from '../read-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { InstitutionForm } from './institution-form';
import { InstitutionTrail } from './institution-trail';
import { newInstitution } from './institution-values';
import { useSaveInstitution } from './use-institutions';

/** School setup → Institutions → Add Institution (INS-02), for Owners. */
export function InstitutionAddScreen() {
  return <SetupOnly ownerOnly>{() => <AddInstitution />}</SetupOnly>;
}

function AddInstitution() {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const categories = useMasterEntries({ type: 'class-categories' });
  const save = useSaveInstitution();
  const oneAtATime = useOneAtATime();
  return (
    <>
      <PageHeader
        title={t('institutionAddTitle')}
        breadcrumb={<InstitutionTrail items={[{ label: t('institutionAddTitle') }]} />}
      />
      {categories.data ? (
        <InstitutionForm
          categories={categories.data}
          saving={save.isPending}
          error={save.error}
          cancelHref="/school/institutions"
          onSave={(values) =>
            oneAtATime((release) =>
              save.mutate(
                { body: newInstitution(values) },
                {
                  onSuccess: () => {
                    toast(t('institutionSaved'));
                    router.replace('/school/institutions');
                  },
                  onError: release,
                },
              ),
            )
          }
        />
      ) : categories.isError ? (
        <ReadFailed error={categories.error} onRetry={() => void categories.refetch()} />
      ) : (
        <CardsSkeleton />
      )}
    </>
  );
}
