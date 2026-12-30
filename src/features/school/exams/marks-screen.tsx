'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs, type Crumb } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { ApiError } from '@/lib/api/api-error';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords, type Translate } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { StaffOnly } from '../setup-only';
import { ROLE } from '@/lib/auth/me';
import { datesheetHref, examScheduleHref, examsHref, marksVerifyHref } from './exam-href';
import { MARKS_ERRORS } from './marks';
import { MarksForm } from './marks-form';
import { paperSectionName } from './paper-section';
import { useExamPapers } from './use-exam-papers';
import { useExams } from './use-exams';
import { useMarksSheet } from './use-marks';

/**
 * The marks of one paper (EXM-11 to EXM-16, EXM-24): its subject teacher types them in, and an Owner or an Admin may
 * too, and verifies them.
 */
export function MarksScreen() {
  return (
    <StaffOnly>
      {({ roleCode }) => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress role={roleCode} />
        </Suspense>
      )}
    </StaffOnly>
  );
}

function FromAddress({ role }: { role: number }) {
  const t = useWords();
  const address = useSearchParams();
  const institutionId = address.get('institution');
  const examId = address.get('exam');
  const paperId = address.get('paper');
  const yearId = address.get('year');
  if (!institutionId || !examId || !paperId) {
    return (
      <>
        <Heading trail={wayBack(t, role)} />
        <EmptyState title={t('errorMarksPaperNotFound')} />
      </>
    );
  }
  const trail = wayBack(t, role, { institutionId, examId, yearId });
  return (
    <>
      <PaperHeading
        institutionId={institutionId}
        yearId={yearId ?? ''}
        examId={examId}
        paperId={paperId}
        trail={trail}
      />
      <Sheet key={paperId} paperId={paperId} role={role} />
    </>
  );
}

/** Where the sheet was opened from: a teacher's papers, an exam's datesheet, or the sheets an admin checks. */
function wayBack(
  t: Translate,
  role: number,
  from?: { institutionId: string; examId: string; yearId: string | null },
): Crumb[] {
  if (role === ROLE.teacherStaff) return [{ label: t('examsTitle'), href: examScheduleHref }];
  if (!from?.yearId) return [{ label: t('marksVerifyTitle'), href: marksVerifyHref }];
  const exam = { id: from.examId, institutionId: from.institutionId, academicYearId: from.yearId };
  return [
    { label: t('examsTitle'), href: examsHref(from.yearId) },
    { label: t('datesheetTitle'), href: datesheetHref(exam) },
  ];
}

/** The title and the way back, with the subject, the exam and the section once they are known. */
function Heading({ paper, trail }: { paper?: string; trail: Crumb[] }) {
  const t = useWords();
  return (
    <PageHeader
      title={t('marksTitle')}
      meta={paper ? <span className="wrap-anywhere">{paper}</span> : undefined}
      breadcrumb={<Breadcrumbs label={t('webBreadcrumb')} items={[...trail, { label: t('marksTitle') }]} />}
    />
  );
}

/** A sheet names its paper by ID alone: the names are read from the exam's list and its datesheet. */
function PaperHeading({
  institutionId,
  yearId,
  examId,
  paperId,
  trail,
}: {
  institutionId: string;
  /** Empty for the current year. */
  yearId: string;
  examId: string;
  paperId: string;
  trail: Crumb[];
}) {
  const t = useWords();
  const exam = useExams(institutionId, yearId).data?.find((one) => one.id === examId);
  const paper = useExamPapers(examId, '').data?.find((one) => one.id === paperId);
  const named =
    exam && paper
      ? `${t('marksSheetPaper', { subject: paper.subject.name, exam: exam.name })} · ${paperSectionName(paper)}`
      : undefined;
  return <Heading paper={named} trail={trail} />;
}

/** A refusal that takes the sheet away, so what was read before is not shown under it. */
const shut = (error: unknown) => error instanceof ApiError && (error.status === 403 || error.status === 404);

function Sheet({ paperId, role }: { paperId: string; role: number }) {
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
              role={role}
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
