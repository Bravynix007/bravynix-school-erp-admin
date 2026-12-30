'use client';

import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { formatInstant, formatSchoolDate } from '@/lib/format/date';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords, type WordKey } from '@/words/words';
import { CardList } from '../card-list';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { sectionName } from '../section-options';
import { SetupOnly } from '../setup-only';
import { marksHref } from './exam-href';
import { MARKS_ERRORS } from './marks';
import { SHEET_STATUS_LOOK } from './sheet-status';
import { SHEET_STATUS, type SheetSummary } from './types';
import { useSheets } from './use-marks';

/** The statuses the list can show, as the app offers them; a Cancelled sheet is not listed. */
const LISTED: { status: number; word: WordKey }[] = [
  { status: SHEET_STATUS.submitted, word: 'marksVerifyToVerify' },
  { status: SHEET_STATUS.draft, word: 'marksStatusDraft' },
  { status: SHEET_STATUS.locked, word: 'marksStatusLocked' },
];

/**
 * The sheets teachers have submitted, the longest-waiting first, for an Owner or an Admin to open, check and lock
 * (EXM-17). The status choice lists the Drafts and the Locked sheets too.
 */
export function MarksVerifyScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {({ societyId }) => (
        <>
          <PageHeader title={t('marksVerifyTitle')} />
          {/* The choice is read from the address, which a static export only has in the browser. */}
          <Suspense fallback={<CardsSkeleton />}>
            <InstitutionScope societyId={societyId}>
              {(institution) => <Sheets institutionId={institution.id} />}
            </InstitutionScope>
          </Suspense>
        </>
      )}
    </SetupOnly>
  );
}

function Sheets({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const [chosen, choose] = useUrlState('status', String(SHEET_STATUS.submitted), (value) =>
    LISTED.some(({ status }) => String(status) === value),
  );
  const list = useSheets(institutionId, Number(chosen));
  // A 404 is the whole Institution's, which the switcher then drops.
  useInstitutionGone(list.error);
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Select
        label={t('marksVerifyFilter')}
        value={chosen}
        options={LISTED.map(({ status, word }) => ({
          value: String(status),
          label: t(word as 'errorGeneric'),
        }))}
        onChange={(event) => choose(event.target.value)}
        className="max-w-xs"
      />
      <CardList
        key={chosen}
        list={list}
        words={MARKS_ERRORS}
        emptyTitle={t('marksVerifyEmptyTitle')}
        emptyMessage={t('marksVerifyEmptyMessage')}
      >
        {(sheet) => <Sheet sheet={sheet} />}
      </CardList>
    </div>
  );
}

function Sheet({ sheet }: { sheet: SheetSummary }) {
  const t = useWords();
  const { paper } = sheet;
  const look = SHEET_STATUS_LOOK[sheet.sheetStatus];
  const lines = [
    t('paperExamLine', { name: sheet.exam.name }),
    paper.sectionName ? sectionName(paper.className ?? '', paper.sectionName) : '',
    t('marksVerifyPaperDay', { day: formatSchoolDate(paper.examDate) }),
    t('marksVerifyStudents', { count: sheet.studentCount, absent: sheet.absentCount }),
    sheet.enteredBy ? t('marksVerifyEnteredBy', { name: sheet.enteredBy.displayName }) : '',
    sheet.submittedBy && sheet.submittedAt
      ? t('marksVerifySubmittedBy', {
          name: sheet.submittedBy.displayName,
          when: formatInstant(sheet.submittedAt),
        })
      : '',
  ].filter(Boolean);
  return (
    <div className="relative flex flex-col gap-1 p-4 hover:bg-sunken/50">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-semibold wrap-anywhere">
          <Link
            href={marksHref(sheet.institutionId, sheet.exam.id, paper.id)}
            className="after:absolute after:inset-0 hover:underline"
          >
            {paper.subject.name}
          </Link>
        </h2>
        {look ? <StatusChip tone={look.tone} label={t(look.word as 'errorGeneric')} /> : null}
      </div>
      {lines.map((line, index) => (
        <p key={index} className="text-caption wrap-anywhere text-ink-secondary">
          {line}
        </p>
      ))}
    </div>
  );
}
