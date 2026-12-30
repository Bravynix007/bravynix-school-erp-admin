'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { formatInstant } from '@/lib/format/date';
import { useFocusIfLost, useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords, type WordKey } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DetailCard } from '../details';
import { ReadFailed, retryFailed } from '../read-failed';
import { ReasonDialog } from '../reason-dialog';
import { RefreshFailed } from '../refresh-failed';
import { RollStudent } from '../roll-student';
import { useSectionOptions } from '../section-options';
import { studentHref } from '../students/student-href';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { RESULT_ERRORS, shut } from './errors';
import { ExamPage } from './exam-page';
import { sheetLook } from './sheet-status';
import { StudentMarksDialog } from './student-marks-dialog';
import {
  SHEET_STATUS,
  type Blocker,
  type Exam,
  type ResultPaper,
  type ResultPreview,
  type ResultStudent,
  type SectionResult,
} from './types';
import { usePublishResult, useResultPreview, useResults, useWithdrawResult } from './use-results';

/** What keeps a result from being published, in words; a publication is said by the page itself. */
const BLOCKER_WORDS: Partial<Record<string, WordKey>> = {
  NO_PAPERS: 'resultsBlockerNoPapers',
  NO_GRADE_BANDS: 'resultsBlockerNoGradeBands',
  SHEETS_NOT_LOCKED: 'resultsBlockerSheets',
};

/** Marks and percentages as people write them: 580, 87.5 and 92.34. */
const plain = (value: number) => Number(value.toFixed(2));

/**
 * School setup → Exams → the results of one exam, a section at a time (EXM-18 to EXM-22), for Owners and Institution
 * Admins: the marks as they stand, what publishing would do, and publishing to the parents or withdrawing.
 */
export function ResultsScreen() {
  const t = useWords();
  return <ExamPage title={t('resultsTitle')}>{(exam) => <OfSections exam={exam} />}</ExamPage>;
}

function OfSections({ exam }: { exam: Exam }) {
  const t = useWords();
  const options = useSectionOptions(exam.institutionId);
  const [asked, choose] = useUrlState('section', '');
  // An address may name a section that is not one of the Institution's.
  const chosen = options.ready && !options.sections.some((section) => section.id === asked) ? '' : asked;
  // Try again goes once the classes and sections are read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <div ref={box} tabIndex={-1} className="flex max-w-3xl flex-col gap-4 rounded-md">
      {options.sections.length > 0 ? (
        <Select
          label={t('datesheetFilterSection')}
          value={chosen}
          placeholder={chosen ? undefined : t('staffTeachingChoose')}
          options={options.sections.map((section) => ({ value: section.id, label: section.name }))}
          onChange={(event) => choose(event.target.value)}
          className="max-w-md"
        />
      ) : null}
      {options.error ? (
        <ReadFailed error={options.error} onRetry={() => void options.retry().then(rescue)} />
      ) : null}
      {chosen ? (
        // Nothing of one section's results, or asked of them, stays over another's.
        <OfSection key={chosen} examId={exam.id} sectionId={chosen} />
      ) : options.ready ? (
        <EmptyState title={t('resultsChooseTitle')} description={t('resultsChooseMessage')} />
      ) : options.error ? null : (
        <CardsSkeleton />
      )}
    </div>
  );
}

function OfSection({ examId, sectionId }: { examId: string; sectionId: string }) {
  const t = useWords();
  const results = useResults(examId, sectionId);
  const preview = useResultPreview(examId, sectionId);
  const reads = [results, preview];
  const failed = reads.find((read) => read.isError);
  const gone = reads.some((read) => shut(read.error));
  const read = results.data && preview.data && !gone;
  const listed = Boolean(read && results.data!.papers.length > 0 && results.data!.students.length > 0);
  // Try again, and a list that a read takes away with what was open over it, leave the keyboard here.
  const [box, rescue] = useFocusWhenGone<HTMLDivElement>(listed);
  // Whose marks are being corrected, held as it was opened: a read may show the student gone from the section while
  // the refusal of their save is still to be seen.
  const [editing, setEditing] = useState<{ student: ResultStudent; papers: ResultPaper[] }>();
  // With the exam or the section gone there is nothing to hold it over, and the page says so.
  if (editing && gone) setEditing(undefined);
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {!results.data || !preview.data || gone ? (
        failed ? (
          <ReadFailed
            error={failed.error}
            words={RESULT_ERRORS}
            onRetry={() => void retryFailed(reads).then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {failed ? <RefreshFailed /> : null}
          {/* A section with no paper has no roll either, so that is said before an empty roll would be. */}
          {results.data.papers.length === 0 ? (
            <EmptyState title={t('errorResultsNoPapers')} description={t('resultsNoPapersMessage')} />
          ) : results.data.students.length === 0 ? (
            <EmptyState title={t('resultsEmptyTitle')} description={t('resultsEmptyMessage')} />
          ) : (
            <>
              <Summary examId={examId} sectionId={sectionId} preview={preview.data} keepFocus={rescue} />
              <Students
                result={results.data}
                onEdit={(student) => setEditing({ student, papers: results.data!.papers })}
              />
            </>
          )}
        </>
      )}
      {editing && !gone ? (
        <StudentMarksDialog
          examId={examId}
          papers={results.data?.papers.length ? results.data.papers : editing.papers}
          student={
            results.data?.students.find((one) => one.studentId === editing.student.studentId) ??
            editing.student
          }
          onClose={() => {
            setEditing(undefined);
            rescue();
          }}
        />
      ) : null}
    </div>
  );
}

function Students({ result, onEdit }: { result: SectionResult; onEdit: (student: ResultStudent) => void }) {
  // A paper not yet Locked can still be corrected; once every one is, the marks are final.
  const open = result.papers.some((paper) => paper.sheetStatus !== SHEET_STATUS.locked);
  return (
    <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
      {result.students.map((student) => (
        <Student
          key={student.studentId}
          student={student}
          onEdit={open ? () => onEdit(student) : undefined}
        />
      ))}
    </ul>
  );
}

/** How many passed and the class average, whether the result is out, and publishing or withdrawing it. */
function Summary({
  examId,
  sectionId,
  preview,
  keepFocus,
}: {
  examId: string;
  sectionId: string;
  preview: ResultPreview;
  keepFocus: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const publish = usePublishResult(examId, sectionId);
  const withdraw = useWithdrawResult();
  // Kept with the question: a read may show the publication gone while its withdrawal is being asked.
  const [asking, setAsking] = useState<'publish' | { withdraw: string }>();
  const { publication, classAveragePercentage: average } = preview;
  const blockers = preview.blockers.filter((blocker) => BLOCKER_WORDS[blocker.code]);

  const ask = (what: NonNullable<typeof asking>) => {
    publish.reset();
    withdraw.reset();
    setAsking(what);
  };
  // What the question was asked from may be gone by now, such as Publish once another person has published.
  const closeQuestion = () => {
    setAsking(undefined);
    keepFocus();
  };
  const done = (message: string) => () => {
    closeQuestion();
    toast(message);
  };

  return (
    <>
      <DetailCard>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col items-start gap-1">
            <p className="font-semibold">
              {t('resultsSummary', { passed: preview.passedStudents, total: preview.totalStudents })}
            </p>
            {average === null ? null : (
              <p className="text-body">{t('resultsAverage', { percentage: plain(average) })}</p>
            )}
            {publication ? (
              <>
                <StatusChip
                  tone="success"
                  wrap
                  label={t('resultsPublishedOn', { date: formatInstant(publication.publishedAt) })}
                />
                <p className="text-body">{t('resultsPublishedNote')}</p>
              </>
            ) : null}
          </div>
          {publication ? (
            // Keyed, so that the button that published does not turn into this one under a second press.
            <Button key="withdraw" variant="secondary" onClick={() => ask({ withdraw: publication.id })}>
              {t('resultsWithdraw')}
            </Button>
          ) : (
            <Button
              key="publish"
              aria-disabled={blockers.length > 0 || undefined}
              onClick={() => ask('publish')}
            >
              {t('resultsPublish')}
            </Button>
          )}
        </div>
      </DetailCard>
      {publication ? null : blockers.map((blocker) => <Blocked key={blocker.code} blocker={blocker} />)}
      {asking === 'publish' ? (
        <ConfirmDialog
          open
          title={t('resultsPublishTitle')}
          consequence={t('resultsPublishMessage')}
          confirmLabel={t('resultsPublish')}
          cancelLabel={t('cancel')}
          loading={publish.isPending}
          onCancel={closeQuestion}
          onConfirm={() =>
            attempt((settled) => publish.mutate(undefined, settled), done(t('resultsPublishedDone')))
          }
        >
          {publish.error ? <WriteFailed error={publish.error} words={RESULT_ERRORS} /> : null}
        </ConfirmDialog>
      ) : null}
      {typeof asking === 'object' ? (
        <ReasonDialog
          title={t('resultsWithdrawTitle')}
          message={t('resultsWithdrawMessage')}
          label={t('resultsWithdrawReason')}
          confirmLabel={t('resultsWithdraw')}
          tooShort={t('resultsWithdrawTooShort')}
          words={RESULT_ERRORS}
          pending={withdraw.isPending}
          error={withdraw.error}
          onConfirm={(reason) =>
            attempt(
              (settled) => withdraw.mutate({ publicationId: asking.withdraw, reason }, settled),
              done(t('resultsWithdrawnDone')),
            )
          }
          onClose={closeQuestion}
        />
      ) : null}
    </>
  );
}

function Blocked({ blocker }: { blocker: Blocker }) {
  const t = useWords();
  return (
    <InlineAlert tone="warning">
      {t(BLOCKER_WORDS[blocker.code] as 'errorGeneric')}
      {blocker.papers?.length ? (
        <ul className="list-disc pl-5">
          {blocker.papers.map((paper) => (
            <li key={paper.examPaperId}>
              {t('resultsBlockerPaper', {
                subject: paper.subject.name,
                status: t(sheetLook(paper.sheetStatus).word as 'errorGeneric'),
              })}
            </li>
          ))}
        </ul>
      ) : null}
    </InlineAlert>
  );
}

/** One student: who they are, and what their marks come to. */
function Student({
  student,
  onEdit,
}: {
  student: ResultStudent;
  /** Absent once every paper's marks are final. */
  onEdit: (() => void) | undefined;
}) {
  const t = useWords();
  const nameId = useId();
  const { percentage } = student;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 p-4">
      <RollStudent student={student} href={studentHref(student.studentId)} nameId={nameId} />
      <div className="flex min-w-0 flex-col items-start gap-2">
        {percentage === null ? (
          <p className="text-body">{t('resultsNoMarks')}</p>
        ) : (
          <>
            <p className="text-body">
              {t('resultsStudentMarks', {
                obtained: plain(student.totalObtained),
                total: plain(student.totalMax),
                percentage: plain(percentage),
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              {student.gradeName ? (
                <StatusChip tone="neutral" wrap label={t('resultsGrade', { grade: student.gradeName })} />
              ) : null}
              <StatusChip
                tone={student.isPassed ? 'success' : 'error'}
                label={t(student.isPassed ? 'resultsPassed' : 'resultsFailed')}
              />
            </div>
          </>
        )}
        {onEdit ? (
          <Button variant="secondary" size="sm" aria-describedby={nameId} onClick={onEdit}>
            {t('studentMarksEdit')}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
