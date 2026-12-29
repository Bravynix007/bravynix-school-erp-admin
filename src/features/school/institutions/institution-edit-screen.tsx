'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import type { MasterEntry } from '../masters/masters-api';
import { useMasterEntries } from '../masters/use-masters';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { InstitutionForm } from './institution-form';
import { institutionHref } from './institution-href';
import { InstitutionTrail } from './institution-trail';
import { institutionChange } from './institution-values';
import type { Institution } from './types';
import { useInstitution, useSaveInstitution } from './use-institutions';

/** School setup → one Institution → Edit (INS-04), for Owners. */
export function InstitutionEditScreen() {
  const t = useWords();
  return (
    <SetupOnly ownerOnly>
      {() => (
        <ChosenRecord notFound={t('errorInstitutionNotFound')}>{(id) => <EditById id={id} />}</ChosenRecord>
      )}
    </SetupOnly>
  );
}

function EditById({ id }: { id: string }) {
  const t = useWords();
  const query = useInstitution(id, { readAgain: true });
  const categories = useMasterEntries({ type: 'class-categories' });
  const { form, ...edit } = useEditRead(query);
  const failed = [query, categories].find((read) => read.isError);

  const title = t('institutionEditTitle');
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={
          <InstitutionTrail
            items={[
              ...(query.data ? [{ label: query.data.name, href: institutionHref(id) }] : []),
              { label: t('institutionEdit') },
            ]}
          />
        }
      />
      {edit.record && categories.data ? (
        <div ref={form} className="flex flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <EditForm
            key={edit.key}
            institution={edit.record}
            categories={categories.data}
            onReload={edit.startAgain}
          />
        </div>
      ) : failed ? (
        <ReadFailed
          error={failed.error}
          notFound={t('errorInstitutionNotFound')}
          onRetry={() => void failed.refetch()}
        />
      ) : (
        <CardsSkeleton />
      )}
    </>
  );
}

function EditForm({
  institution,
  categories,
  onReload,
}: {
  institution: Institution;
  categories: MasterEntry[];
  onReload: () => Promise<void>;
}) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useSaveInstitution();
  const oneAtATime = useOneAtATime();
  // What the form started from. Its version goes with the save, so a change made meanwhile is not written over.
  const [start] = useState(institution);
  const href = institutionHref(start.id);
  return (
    <InstitutionForm
      existing={start}
      categories={categories}
      saving={save.isPending}
      error={save.error}
      cancelHref={href}
      onReload={() => void onReload()}
      onSave={(values) =>
        oneAtATime((release) =>
          save.mutate(
            { id: start.id, body: institutionChange(values, start.version) },
            {
              onSuccess: () => {
                toast(t('institutionSaved'));
                router.replace(href);
              },
              onError: release,
            },
          ),
        )
      }
    />
  );
}
