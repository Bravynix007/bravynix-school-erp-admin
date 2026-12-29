'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { ApiError } from '@/lib/api/api-error';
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
  // Counts the reloads, so that each starts a new form; nothing else replaces what is being typed.
  const [reload, setReload] = useState(0);
  // The form starts from a read made since the page opened, not from an old copy whose save would be refused.
  const [read, setRead] = useState(false);
  if (!read && query.isSuccess && query.isFetchedAfterMount) setRead(true);
  // One that is not there any more is not edited from what was read before. Any other read that fails later leaves
  // the form, and what was typed in it, where it is.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const ready = read && query.data && categories.data && !gone;
  // A new form replaces the Reload button that asked for it: the keyboard goes to its first field.
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reload > 0) form.current?.querySelector<HTMLElement>('input:not([readonly])')?.focus();
  }, [reload]);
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
      {ready ? (
        <div ref={form} className="flex flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <EditForm
            key={reload}
            institution={query.data}
            categories={categories.data}
            onReload={async () => {
              // Only a read that worked replaces what was typed.
              if ((await query.refetch()).isSuccess) setReload((count) => count + 1);
            }}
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
