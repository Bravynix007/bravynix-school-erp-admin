'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { WholeDates } from '@/components/ui/whole-dates';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope } from '../institutions/institution-switcher';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
import { EXAM_ERRORS } from './errors';
import { ExamDialog } from './exam-dialog';
import { datesheetHref, resultsHref } from './exam-href';
import { EXAM_TYPES } from './exam-types';
import { useDeactivateExam, useExams } from './use-exams';

/** School setup → Exams (EXM-01 to EXM-04), for Owners and Institution Admins. */
export function ExamsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('examsTitle')} meta={t('examsDetail')} />
          {/* The year in the address is read with `useSearchParams`, which needs this in a static export. */}
          <Suspense fallback={<CardsSkeleton />}>
            <InstitutionScope societyId={role.societyId}>
              {(institution) => <Exams institutionId={institution.id} />}
            </InstitutionScope>
          </Suspense>
        </>
      )}
    </SetupOnly>
  );
}

function Exams({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const years = useAcademicYears(institutionId);
  const [asked, choose] = useUrlState('year', '');
  // An address may name a year that is not one of this Institution's.
  const chosen = years.data && !years.data.some((year) => year.id === asked) ? '' : asked;
  const shown = years.data?.find((year) => (chosen ? year.id === chosen : year.isCurrent));
  // A picked year that goes takes its list, and what had the keyboard there, with it.
  const [picker] = useFocusWhenGone<HTMLSelectElement>(years.data !== undefined && chosen !== '');
  return (
    <>
      {years.data?.length ? (
        <Select
          ref={picker}
          label={t('examsFilterYear')}
          value={shown?.id ?? ''}
          placeholder={shown ? undefined : t('staffTeachingChoose')}
          options={years.data.map((year) => ({ value: year.id, label: year.name }))}
          onChange={(event) => choose(event.target.value)}
          className="max-w-md"
        />
      ) : null}
      {/* Nothing opened for one year stays open over another's list. */}
      <ExamsOfYear key={chosen} institutionId={institutionId} chosen={chosen} />
    </>
  );
}

function ExamsOfYear({ institutionId, chosen }: { institutionId: string; chosen: string }) {
  const t = useWords();
  const years = useAcademicYears(institutionId);
  const list = useExams(institutionId, chosen);
  const deactivate = useDeactivateExam(institutionId);
  return (
    <RecordList
      list={list}
      ofInstitution
      errors={EXAM_ERRORS}
      caption={t('examsTitle')}
      name={{
        header: t('examName'),
        text: (exam) => exam.name,
        beside: (exam) =>
          exam.datesheetPublishedAt ? (
            <StatusChip tone="success" label={t('examDatesheetPublished')} />
          ) : null,
      }}
      columns={[
        {
          key: 'type',
          header: t('examType'),
          cell: (exam) => {
            const type = EXAM_TYPES.find(({ code }) => code === exam.examType);
            return type ? t(type.word) : '—';
          },
        },
        {
          key: 'dates',
          header: t('webDates'),
          cell: (exam) => (
            <span>
              <WholeDates
                text={t('examDates', {
                  start: formatSchoolDate(exam.startDate),
                  end: formatSchoolDate(exam.endDate),
                })}
              />
            </span>
          ),
        },
      ]}
      empty={{ title: t('examsEmptyTitle'), description: t('examsEmptyMessage') }}
      addLabel={t('examAdd')}
      editLabel={t('examEdit')}
      actions={(exam, named) => (
        <>
          <LinkButton
            href={datesheetHref(exam)}
            variant="secondary"
            size="sm"
            aria-describedby={named['aria-describedby']}
          >
            {t('examDatesheet')}
          </LinkButton>
          <LinkButton
            href={resultsHref(exam)}
            variant="secondary"
            size="sm"
            aria-describedby={named['aria-describedby']}
          >
            {t('examResults')}
          </LinkButton>
        </>
      )}
      form={(exam, onClose) => (
        <ExamDialog
          institutionId={institutionId}
          exam={exam}
          // An exam is changed in its own year; a new one joins the year shown.
          year={years.data?.find((year) =>
            exam ? year.id === exam.academicYearId : chosen ? year.id === chosen : year.isCurrent,
          )}
          onClose={onClose}
        />
      )}
      deactivation={{
        label: t('examDeactivate'),
        title: (exam) => t('examDeactivateTitle', { name: exam.name }),
        consequence: t('examDeactivateMessage'),
        done: () => t('examDeactivated'),
        write: deactivate,
      }}
    />
  );
}
