'use client';

import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useWords } from '@/words/words';
import { ChosenRecord } from '../chosen-record';
import { backToList } from '../list-href';
import { SetupOnly } from '../setup-only';
import { ImportFlow } from './import-flow';
import type { ImportKind } from './types';

/** The upload of one kind of record from a file, under its list, for Owners and Institution Admins. */
export function ImportScreen({ kind }: { kind: ImportKind }) {
  const t = useWords();
  const title = t(kind.title as 'importStudentsTitle');
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={title}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[{ label: t(kind.listTitle as 'studentsTitle'), href: kind.list }, { label: title }]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorInstitutionNotFound')}>
            {(institutionId) => <Upload kind={kind} institutionId={institutionId} />}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function Upload({ kind, institutionId }: { kind: ImportKind; institutionId: string }) {
  // The list as it was when this page was opened from it.
  const back = backToList(kind.list, useSearchParams().toString());
  return <ImportFlow kind={kind} institutionId={institutionId} backHref={back} />;
}
