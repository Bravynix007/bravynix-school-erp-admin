'use client';

import { useId } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkButton } from '@/components/ui/link-button';
import { StatusChip } from '@/components/ui/status-chip';
import { WholeDates } from '@/components/ui/whole-dates';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { formatDay } from '../home/format';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { sectionName } from '../section-options';
import { TeacherOnly } from '../setup-only';
import { marksHref } from './exam-href';
import type { MyPaper } from './types';
import { useMyPapers } from './use-marks';

/** A teacher's papers to mark and to invigilate, by day (EXM-10). */
export function MyPapersScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {({ societyId }) => (
        <>
          <PageHeader title={t('myPapersTitle')} />
          <InstitutionScope societyId={societyId}>
            {(institution) => <Papers institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </TeacherOnly>
  );
}

function Papers({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const list = useMyPapers(institutionId);
  // A 404 can be the whole Institution's, which the switcher then drops.
  useInstitutionGone(list.error);
  // Try again goes once the list is read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const days = [...new Set(list.data?.map((paper) => paper.examDate))];
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {list.data && list.isError ? <RefreshFailed /> : null}
      {!list.data ? (
        list.isError ? (
          <ReadFailed
            error={list.error}
            // Here a 404 is about the person's own staff record.
            words={{ NOT_FOUND: 'errorMyPapersNotFound' }}
            onRetry={() => void list.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : days.length === 0 ? (
        <EmptyState title={t('myPapersEmptyTitle')} description={t('myPapersEmptyMessage')} />
      ) : (
        days.map((day) => (
          <Day
            key={day}
            day={day}
            institutionId={institutionId}
            papers={list.data.filter((paper) => paper.examDate === day)}
          />
        ))
      )}
    </div>
  );
}

/** One day of papers, under its date. */
function Day({ day, papers, institutionId }: { day: string; papers: MyPaper[]; institutionId: string }) {
  const t = useWords();
  const language = useLanguage();
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div>
        <h2 id={headingId} className="text-h3 font-semibold">
          <WholeDates
            text={t('datesheetDayDate', {
              day: formatDay(day, language, { weekday: 'long' }),
              date: formatSchoolDate(day),
            })}
          />
        </h2>
        <p className="text-caption text-ink-secondary">{t('datesheetDayCount', { count: papers.length })}</p>
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {papers.map((paper) => (
          <Paper key={paper.id} paper={paper} institutionId={institutionId} />
        ))}
      </ul>
    </section>
  );
}

function Paper({ paper, institutionId }: { paper: MyPaper; institutionId: string }) {
  const t = useWords();
  const subjectId = useId();
  const lines = [
    t('paperExamLine', { name: paper.exam.name }),
    sectionName(paper.className ?? '', paper.sectionName ?? ''),
    t('timeSlotTimes', { start: paper.startTime, end: paper.endTime }),
    paper.roomName ? t('paperRoom', { room: paper.roomName }) : '',
    t('paperMarks', { max: paper.maxMarks, passing: paper.passingMarks }),
  ].filter(Boolean);
  // The marks are the subject teacher's to enter; an invigilator only watches.
  const marks = paper.duties.includes('subjectTeacher');
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h3 id={subjectId} className="font-medium wrap-anywhere">
          {paper.subject.name}
        </h3>
        {lines.map((line, index) => (
          <p key={index} className="text-caption wrap-anywhere text-ink-secondary">
            {line}
          </p>
        ))}
        <div className="mt-2 flex flex-wrap gap-2">
          {marks ? <StatusChip tone="info" label={t('paperDutyMarks')} /> : null}
          {paper.duties.includes('invigilator') ? (
            <StatusChip tone="info" label={t('paperDutyInvigilate')} />
          ) : null}
        </div>
      </div>
      {marks ? (
        <LinkButton
          href={marksHref(institutionId, paper.exam.id, paper.id)}
          variant="secondary"
          size="sm"
          aria-describedby={subjectId}
        >
          {t('paperMarksEnter')}
        </LinkButton>
      ) : null}
    </li>
  );
}
