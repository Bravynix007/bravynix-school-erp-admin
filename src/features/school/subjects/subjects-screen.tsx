'use client';

import { PageHeader } from '@/components/shell/page-header';
import { Mono } from '@/components/ui/mono';
import { useWords } from '@/words/words';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
import { SUBJECT_ERRORS } from './errors';
import { SubjectDialog } from './subject-dialog';
import { useDeactivateSubject, useSubjects } from './use-subjects';

/** School setup → Subjects (SUB-01 to SUB-04), for Owners and Institution Admins. */
export function SubjectsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <>
          <PageHeader title={t('subjectsTitle')} meta={t('subjectsDetail')} />
          <div className="flex flex-col gap-4">
            <Subjects />
          </div>
        </>
      )}
    </SetupOnly>
  );
}

function Subjects() {
  const t = useWords();
  const list = useSubjects();
  const deactivate = useDeactivateSubject();
  return (
    <RecordList
      list={list}
      errors={SUBJECT_ERRORS}
      caption={t('subjectsTitle')}
      name={{ header: t('subjectName'), text: (subject) => subject.name }}
      columns={[
        {
          key: 'code',
          header: t('subjectCode'),
          cell: (subject) => (subject.code ? <Mono className="wrap-anywhere">{subject.code}</Mono> : '—'),
        },
      ]}
      empty={{ title: t('subjectsEmptyTitle'), description: t('subjectsEmptyMessage') }}
      addLabel={t('subjectAdd')}
      editLabel={t('subjectEdit')}
      form={(subject, onClose) => <SubjectDialog subject={subject} onClose={onClose} />}
      deactivation={{
        label: t('subjectDeactivate'),
        title: (subject) => t('subjectDeactivateTitle', { name: subject.name }),
        consequence: t('subjectDeactivateMessage'),
        done: (subject) => t('subjectDeactivated', { name: subject.name }),
        write: deactivate,
      }}
    />
  );
}
