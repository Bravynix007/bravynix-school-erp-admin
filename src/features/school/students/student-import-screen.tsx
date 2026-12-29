'use client';

import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useWords } from '@/words/words';
import { ChosenRecord } from '../chosen-record';
import { ImportFlow } from '../imports/import-flow';
import { SetupOnly } from '../setup-only';
import { backToStudentsHref } from './student-href';
import { STUDENT_IMPORT } from './student-import';

/** School setup → Students → Upload from a file, for Owners and Institution Admins. */
export function StudentImportScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader
            title={t('importStudentsTitle')}
            breadcrumb={
              <Breadcrumbs
                label={t('webBreadcrumb')}
                items={[
                  { label: t('studentsTitle'), href: '/school/students' },
                  { label: t('importStudentsTitle') },
                ]}
              />
            }
          />
          <ChosenRecord param="institution" notFound={t('errorInstitutionNotFound')}>
            {(institutionId) => <ImportStudents institutionId={institutionId} />}
          </ChosenRecord>
        </>
      )}
    </SetupOnly>
  );
}

function ImportStudents({ institutionId }: { institutionId: string }) {
  const back = backToStudentsHref(useSearchParams().toString());
  return <ImportFlow kind={STUDENT_IMPORT} institutionId={institutionId} backHref={back} />;
}
