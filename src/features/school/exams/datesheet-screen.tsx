'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { WholeDates } from '@/components/ui/whole-dates';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { formatDay } from '../home/format';
import { RecordList } from '../record-list';
import { useSectionOptions } from '../section-options';
import { EXAM_ERRORS, PAPER_ERRORS } from './errors';
import { ExamPage } from './exam-page';
import { marksHref } from './exam-href';
import { PaperDialog } from './paper-dialog';
import { paperSectionName } from './paper-section';
import { PublishDatesheetDialog } from './publish-datesheet';
import type { Exam } from './types';
import { useExamPapers, useRemovePaper } from './use-exam-papers';

/** School setup → Exams → the datesheet of one exam (EXM-05 to EXM-09), for Owners and Institution Admins. */
export function DatesheetScreen() {
  const t = useWords();
  return (
    <ExamPage
      title={t('datesheetTitle')}
      status={(exam) =>
        exam.datesheetPublishedAt ? <StatusChip tone="success" label={t('examDatesheetPublished')} /> : null
      }
    >
      {(exam) => <Papers exam={exam} />}
    </ExamPage>
  );
}

function Papers({ exam }: { exam: Exam }) {
  const t = useWords();
  const options = useSectionOptions(exam.institutionId);
  const [asked, choose] = useUrlState('section', '');
  // An address may name a section that is not one of the Institution's.
  const chosen = options.ready && !options.sections.some((section) => section.id === asked) ? '' : asked;
  // The keyboard stays on the page when Publish goes.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(!exam.datesheetPublishedAt);
  return (
    <div ref={page} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {options.sections.length > 0 ? (
        <Select
          label={t('datesheetFilterSection')}
          value={chosen}
          options={[
            { value: '', label: t('studentsFilterAny') },
            ...options.sections.map((section) => ({ value: section.id, label: section.name })),
          ]}
          onChange={(event) => choose(event.target.value)}
          className="max-w-md"
        />
      ) : null}
      {/* Nothing opened for one section stays open over another's papers, once another is picked. A section that is
          closed meanwhile is not a pick: an open form stays, with what was typed. */}
      <PapersOfSection key={asked} exam={exam} sectionId={chosen} keepFocus={rescue} />
    </div>
  );
}

function PapersOfSection({
  exam,
  sectionId,
  keepFocus,
}: {
  exam: Exam;
  sectionId: string;
  /** For when what had the keyboard is gone. */
  keepFocus: () => void;
}) {
  const t = useWords();
  const language = useLanguage();
  const list = useExamPapers(exam.id, sectionId);
  const remove = useRemovePaper(exam.institutionId, exam.id);
  // Kept here, not with the button: the question stays, with why it was refused, when the button goes.
  const [publishing, setPublishing] = useState(false);
  const line = (text: string) => (
    <span className="text-caption wrap-anywhere text-ink-secondary">{text}</span>
  );
  return (
    <>
      <RecordList
        list={list}
        errors={PAPER_ERRORS}
        // Of the list, a 404 is about the exam, not about a paper.
        readErrors={EXAM_ERRORS}
        caption={t('datesheetTitle')}
        name={{
          header: t('paperSubject'),
          text: (paper) => `${paper.subject.name} · ${paperSectionName(paper)}`,
          below: (paper) => (
            <>
              {paper.roomName ? line(t('paperRoom', { room: paper.roomName })) : null}
              {paper.subjectTeacher
                ? line(t('paperTeacher', { name: paper.subjectTeacher.displayName }))
                : null}
              {paper.invigilator
                ? line(t('paperInvigilator', { name: paper.invigilator.displayName }))
                : null}
            </>
          ),
        }}
        columns={[
          {
            key: 'day',
            header: t('paperDate'),
            cell: (paper) => (
              <span>
                <WholeDates
                  text={t('datesheetDayDate', {
                    day: formatDay(paper.examDate, language, { weekday: 'long' }),
                    date: formatSchoolDate(paper.examDate),
                  })}
                />
              </span>
            ),
          },
          {
            key: 'time',
            header: t('webTime'),
            cell: (paper) => (
              <span className="whitespace-nowrap">
                {t('timeSlotTimes', { start: paper.startTime, end: paper.endTime })}
              </span>
            ),
          },
          {
            key: 'marks',
            header: t('paperMarksOpen'),
            cell: (paper) => (
              <span>{t('paperMarks', { max: paper.maxMarks, passing: paper.passingMarks })}</span>
            ),
          },
        ]}
        empty={
          sectionId
            ? { title: t('datesheetNoMatchTitle'), description: t('datesheetNoMatchMessage') }
            : { title: t('datesheetEmptyTitle'), description: t('datesheetEmptyMessage') }
        }
        addLabel={t('paperAdd')}
        alsoAdd={
          exam.datesheetPublishedAt ? null : (
            <Button variant="secondary" onClick={() => setPublishing(true)}>
              {t('datesheetPublish')}
            </Button>
          )
        }
        editLabel={t('paperEdit')}
        actions={(paper, named) => (
          <LinkButton
            href={marksHref(exam.institutionId, exam.id, paper.id, exam.academicYearId)}
            variant="secondary"
            size="sm"
            aria-describedby={named['aria-describedby']}
          >
            {t('paperMarksOpen')}
          </LinkButton>
        )}
        form={(paper, onClose) => (
          <PaperDialog exam={exam} paper={paper} sectionId={sectionId} onClose={onClose} />
        )}
        deactivation={{
          label: t('paperRemove'),
          title: (paper) => t('paperRemoveTitle', { subject: paper.subject.name }),
          consequence: t('paperRemoveMessage'),
          done: () => t('paperRemoved'),
          write: remove,
        }}
      />
      {publishing ? (
        <PublishDatesheetDialog
          exam={exam}
          onClose={() => {
            setPublishing(false);
            keepFocus();
          }}
        />
      ) : null}
    </>
  );
}
