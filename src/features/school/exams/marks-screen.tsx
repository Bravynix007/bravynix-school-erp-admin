'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { ApiError } from '@/lib/api/api-error';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { sectionName } from '../section-options';
import { TeacherOnly } from '../setup-only';
import { examScheduleHref } from './exam-href';
import { MARKS_ERRORS } from './marks';
import { MarksForm } from './marks-form';
import { useExamPapers } from './use-exam-papers';
import { useExams } from './use-exams';
import { useMarksSheet } from './use-marks';

/** The marks of one paper, typed in by its subject teacher (EXM-11 to EXM-13). */
export function MarksScreen() {
  return (
    <TeacherOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress />
        </Suspense>
      )}
    </TeacherOnly>
  );
}

function FromAddress() {
  const t = useWords();
  const address = useSearchParams();
  const institutionId = address.get('institution');
  const examId = address.get('exam');
  const paperId = address.get('paper');
  if (!institutionId || !examId || !paperId) {
    return (
      <>
        <Heading />
        <EmptyState title={t('errorMarksPaperNotFound')} />
      </>
    );
  }
  return (
    <>
      <PaperHeading institutionId={institutionId} examId={examId} paperId={paperId} />
      <Sheet key={paperId} paperId={paperId} />
    </>
  );
}

/** The title and the way back, with the subject, the exam and the section once they are known. */
function Heading({ paper }: { paper?: string }) {
  const t = useWords();
  return (
    <PageHeader
      title={t('marksTitle')}
      meta={paper ? <span className="wrap-anywhere">{paper}</span> : undefined}
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[{ label: t('examsTitle'), href: examScheduleHref }, { label: t('marksTitle') }]}
        />
      }
    />
  );
}

/** A sheet names its paper by ID alone: the names are read from the exam's list and its datesheet. */
function PaperHeading({
  institutionId,
  examId,
  paperId,
}: {
  institutionId: string;
  examId: string;
  paperId: string;
}) {
  const t = useWords();
  const exam = useExams(institutionId, '').data?.find((one) => one.id === examId);
  const paper = useExamPapers(examId, '').data?.find((one) => one.id === paperId);
  const named =
    exam && paper
      ? `${t('marksSheetPaper', { subject: paper.subject.name, exam: exam.name })} · ${sectionName(
          paper.className ?? '',
          paper.sectionName ?? '',
        )}`
      : undefined;
  return <Heading paper={named} />;
}

/** A refusal that takes the sheet away, so what was read before is not shown under it. */
const shut = (error: unknown) => error instanceof ApiError && (error.status === 403 || error.status === 404);

function Sheet({ paperId }: { paperId: string }) {
  const t = useWords();
  const sheet = useMarksSheet(paperId);
  // Try again goes once the sheet is read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {!sheet.data || shut(sheet.error) ? (
        sheet.isError ? (
          <ReadFailed
            error={sheet.error}
            words={MARKS_ERRORS}
            onRetry={() => void sheet.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {sheet.isError ? <RefreshFailed /> : null}
          {sheet.data.roster.length === 0 ? (
            <EmptyState title={t('marksEmptyTitle')} description={t('marksEmptyMessage')} />
          ) : (
            <MarksForm
              paperId={paperId}
              sheet={sheet.data}
              reading={sheet.isFetching}
              onReadAgain={() => void sheet.refetch().then(rescue)}
            />
          )}
        </>
      )}
    </div>
  );
}
