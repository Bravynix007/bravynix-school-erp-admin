'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { WholeDates } from '@/components/ui/whole-dates';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { SetupOnly } from '../setup-only';
import { EXAM_ERRORS } from './errors';
import { examsHref } from './exam-href';
import type { Exam } from './types';
import { useExams } from './use-exams';

interface PageOfExam {
  title: string;
  /** Beside the line that names the exam. */
  status?: (exam: Exam) => ReactNode;
  children: (exam: Exam) => ReactNode;
}

/**
 * A page about one exam, such as its datesheet or its results, for Owners and Institution Admins. The address names
 * the exam with its Institution and year, as no endpoint reads one exam: it is found in their list.
 */
export function ExamPage(page: PageOfExam) {
  return (
    <SetupOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress {...page} />
        </Suspense>
      )}
    </SetupOnly>
  );
}

function FromAddress(page: PageOfExam) {
  const t = useWords();
  const address = useSearchParams();
  const institutionId = address.get('institution');
  const yearId = address.get('year');
  const examId = address.get('exam');
  if (!institutionId || !yearId || !examId) {
    return (
      <>
        <Heading title={page.title} />
        <EmptyState title={t('errorExamNotFound')} />
      </>
    );
  }
  return <OfExam key={examId} {...page} institutionId={institutionId} yearId={yearId} examId={examId} />;
}

/** The title and the way back, with the exam once it is known. */
function Heading({ title, status, exam }: Pick<PageOfExam, 'title' | 'status'> & { exam?: Exam }) {
  const t = useWords();
  return (
    <PageHeader
      title={title}
      meta={
        exam ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="wrap-anywhere">
              <WholeDates
                text={t('datesheetExamLine', {
                  exam: exam.name,
                  start: formatSchoolDate(exam.startDate),
                  end: formatSchoolDate(exam.endDate),
                })}
              />
            </span>
            {status?.(exam)}
          </span>
        ) : undefined
      }
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[
            { label: t('examsTitle'), href: exam ? examsHref(exam.academicYearId) : '/school/exams' },
            { label: title },
          ]}
        />
      }
    />
  );
}

function OfExam({
  institutionId,
  yearId,
  examId,
  ...page
}: PageOfExam & { institutionId: string; yearId: string; examId: string }) {
  const exams = useExams(institutionId, yearId);
  const t = useWords();
  const exam = exams.data?.find((one) => one.id === examId);
  // The keyboard stays on the page when the exam is taken out, with whatever was open over it.
  const [whole] = useFocusWhenGone<HTMLDivElement>(exam !== undefined);
  return (
    <div ref={whole} tabIndex={-1} className="rounded-md">
      <Heading {...page} exam={exam} />
      {exam ? (
        page.children(exam)
      ) : exams.isPending ? (
        <CardsSkeleton />
      ) : exams.data ? (
        <EmptyState title={t('errorExamNotFound')} />
      ) : (
        <ReadFailed error={exams.error} words={EXAM_ERRORS} onRetry={() => void exams.refetch()} />
      )}
    </div>
  );
}
