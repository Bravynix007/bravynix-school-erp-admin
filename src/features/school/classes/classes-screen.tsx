'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { InstitutionScope } from '../institutions/institution-switcher';
import { RecordList } from '../record-list';
import { sectionsHref } from '../sections/sections-href';
import { SetupOnly } from '../setup-only';
import { ClassBulkDialog } from './class-bulk-dialog';
import { ClassDialog } from './class-dialog';
import { CLASS_ERRORS } from './errors';
import { useClasses, useDeactivateClass } from './use-classes';

/** School setup → Classes (CLS-01 to CLS-05), for Owners and Institution Admins. */
export function ClassesScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('classesTitle')} meta={t('classesDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => <Classes institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function Classes({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const list = useClasses(institutionId);
  const deactivate = useDeactivateClass(institutionId);
  const [addingSeveral, setAddingSeveral] = useState(false);
  const [severalButton, keepFocus] = useFocusIfLost<HTMLButtonElement>();
  return (
    <>
      <RecordList
        list={list}
        ofInstitution
        errors={CLASS_ERRORS}
        caption={t('classesTitle')}
        name={{ header: t('classDisplayName'), text: (schoolClass) => schoolClass.displayName }}
        columns={[
          {
            key: 'category',
            header: t('webCategory'),
            cell: (schoolClass) => <span className="wrap-anywhere">{schoolClass.category.name}</span>,
          },
          {
            key: 'sections',
            header: t('sectionsTitle'),
            cell: (schoolClass) => t('classSections', { count: schoolClass.sectionCount }),
          },
          {
            key: 'code',
            header: t('classCode'),
            cell: (schoolClass) =>
              schoolClass.code ? <Mono className="wrap-anywhere">{schoolClass.code}</Mono> : '—',
          },
        ]}
        empty={{ title: t('classesEmptyTitle'), description: t('classesEmptyMessage') }}
        addLabel={t('classAdd')}
        alsoAdd={
          <Button ref={severalButton} variant="secondary" onClick={() => setAddingSeveral(true)}>
            {t('classAddSeveral')}
          </Button>
        }
        editLabel={t('classEdit')}
        actions={(schoolClass, named) => (
          <LinkButton
            href={sectionsHref(institutionId, schoolClass.id)}
            variant="secondary"
            size="sm"
            aria-describedby={named['aria-describedby']}
          >
            {t('classOpenSections')}
          </LinkButton>
        )}
        form={(schoolClass, onClose) => (
          <ClassDialog institutionId={institutionId} schoolClass={schoolClass} onClose={onClose} />
        )}
        deactivation={{
          label: t('classDeactivate'),
          title: (schoolClass) => t('classDeactivateTitle', { name: schoolClass.displayName }),
          consequence: t('classDeactivateMessage'),
          done: (schoolClass) => t('classDeactivated', { name: schoolClass.displayName }),
          write: deactivate,
        }}
      />
      {addingSeveral && list.data ? (
        <ClassBulkDialog
          institutionId={institutionId}
          added={new Set(list.data.map((schoolClass) => schoolClass.predefinedClass.id))}
          onClose={() => {
            setAddingSeveral(false);
            keepFocus();
          }}
        />
      ) : null}
    </>
  );
}
