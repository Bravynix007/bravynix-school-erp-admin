'use client';

import { Suspense, useEffect, useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { KeyValueList } from '@/components/ui/key-value-list';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { formatInstant } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DetailCard } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { AdminStudentPage, TeacherStudentPage, type SubpageStudent } from '../students/student-subpage';
import { shut, STUDENT_RESULT_ERRORS } from './errors';
import { ResultChips } from './result-chips';
import { plain } from './result-format';
import type { ResultCard, StudentResults } from './types';
import { useStudentResults } from './use-results';

const cards = (student: SubpageStudent) => (
  // The year in the address is read with `useSearchParams`, which needs this in a static export.
  <Suspense fallback={<CardsSkeleton />}>
    <Results studentId={student.id} />
  </Suspense>
);

/** School setup → Students → a student's exam results (EXM-23), for Owners and Institution Admins. */
export function StudentResultsScreen() {
  const t = useWords();
  return <AdminStudentPage title={t('resultsTitle')}>{cards}</AdminStudentPage>;
}

/** My students → a student's exam results, for their teacher. */
export function ClassroomResultsScreen() {
  const t = useWords();
  return <TeacherStudentPage title={t('resultsTitle')}>{cards}</TeacherStudentPage>;
}

/** Each exam's result of one year as the marks stand, published or not. */
function Results({ studentId }: { studentId: string }) {
  const t = useWords();
  const [chosen, choose] = useUrlState('year', '');
  const query = useStudentResults(studentId, chosen);
  // Kept from the last read: the years stay to choose from while another year is read, and when it cannot be.
  const [years, setYears] = useState<StudentResults['years']>([]);
  if (query.data && query.data.years !== years) setYears(query.data.years);
  // A 404 with a year picked may be the year's: deleted since, or named by an old address. The current year is read
  // instead, which answers 404 itself for a student who is gone.
  const lost = chosen !== '' && query.error instanceof ApiError && query.error.status === 404;
  useEffect(() => {
    if (lost) choose('');
  }, [lost, choose]);
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const shown = years.find((year) => (chosen ? year.id === chosen : year.isCurrent));
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {years.length > 0 ? (
        <Select
          label={t('examsFilterYear')}
          value={shown?.id ?? ''}
          placeholder={shown ? undefined : t('staffTeachingChoose')}
          options={years.map((year) => ({ value: year.id, label: year.name }))}
          onChange={(event) => choose(event.target.value)}
        />
      ) : null}
      {!query.data || shut(query.error) ? (
        query.isError && !lost ? (
          <ReadFailed
            error={query.error}
            words={STUDENT_RESULT_ERRORS}
            onRetry={() => void query.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {query.isError ? <RefreshFailed /> : null}
          {query.data.results.length === 0 ? (
            <EmptyState title={t('studentResultsEmptyTitle')} description={t('studentResultsEmptyMessage')} />
          ) : (
            query.data.results.map((card, index) => <Card key={`${card.exam.id}.${index}`} card={card} />)
          )}
        </>
      )}
    </div>
  );
}

/** One exam's result: the totals, the grade and pass, whether parents see it, and each subject's marks. */
function Card({ card }: { card: ResultCard }) {
  const t = useWords();
  return (
    <DetailCard title={card.exam.name}>
      <div className="flex flex-col gap-3">
        <p className="text-body">
          {t('resultsStudentMarks', {
            obtained: plain(card.totalObtained),
            total: plain(card.totalMax),
            percentage: plain(card.percentage),
          })}
        </p>
        <div className="flex flex-wrap gap-2">
          <ResultChips gradeName={card.gradeName} isPassed={card.isPassed} />
          {card.publishedAt === null ? (
            <StatusChip tone="warning" label={t('studentResultsNotPublished')} />
          ) : (
            <StatusChip
              tone="neutral"
              wrap
              label={t('resultsPublishedOn', { date: formatInstant(card.publishedAt) })}
            />
          )}
        </div>
        <KeyValueList
          items={card.subjects.map((subject) => ({
            label: subject.subject,
            value: (
              <>
                {subject.isAbsent || subject.obtainedMarks === null
                  ? t('studentResultsAbsent')
                  : t('studentResultsSubjectMarks', {
                      obtained: plain(subject.obtainedMarks),
                      max: subject.maxMarks,
                    })}
                {subject.verifiedBy ? (
                  <span className="block text-caption text-ink-secondary">
                    {t('studentResultsVerifiedBy', { name: subject.verifiedBy })}
                  </span>
                ) : null}
              </>
            ),
          }))}
        />
      </div>
    </DetailCard>
  );
}
