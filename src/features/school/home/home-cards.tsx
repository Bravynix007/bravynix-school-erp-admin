'use client';

import type { ReactNode } from 'react';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Button } from '@/components/ui/button';
import type { Me } from '@/lib/auth/auth-api';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { FeeTotals } from '../fee-totals';
import { AdminTiles } from './admin-tiles';
import { Banners } from './banners';
import { ChildAttendanceCard } from './child-attendance';
import { ClassAttendanceCard } from './class-attendance';
import { DiaryCard } from './diary-card';
import { EnquiriesCard } from './enquiries-card';
import { EventsCard } from './events-card';
import { HomeHeader } from './home-header';
import { MarksCard, ResultsCard } from './results-cards';
import { TeacherTiles } from './teacher-tiles';
import { TimetableCard } from './timetable-card';
import type { HomeCards, HomeScope } from './types';
import { useHome } from './use-home';
import { useNow } from './use-now';
import { WeekAttendanceCard } from './week-attendance';

/** What every Home has above its cards. `lead` is the choice of Institution or child and its notices. */
export function HomeFrame({
  me,
  lead,
  cards,
  children,
}: {
  me: Me;
  lead?: ReactNode;
  cards?: HomeCards;
  children?: ReactNode;
}) {
  const now = useNow();
  return (
    <div className="flex flex-col gap-4">
      <HomeHeader me={me} cards={cards} now={now} />
      {lead}
      {children}
    </div>
  );
}

/** The Home of one Institution or child: its cards are read in one call (HOME-01). */
export function ScopedHome({
  me,
  scope,
  childName,
  lead,
}: {
  me: Me;
  scope: HomeScope;
  /** The first name of the child a parent is looking at. */
  childName?: string;
  lead?: ReactNode;
}) {
  const t = useWords();
  const home = useHome(scope);
  const retry = () => void home.refetch();
  const cards = home.data?.cards;
  return (
    <HomeFrame me={me} lead={lead} cards={cards}>
      {home.isPending ? <CardsSkeleton /> : null}
      {home.isError && !home.data ? (
        <ReadFailed
          error={home.error}
          notFound={t('studentId' in scope ? 'homeChildNotFound' : 'errorInstitutionNotFound')}
          onRetry={retry}
        />
      ) : null}
      {home.isError && home.data ? (
        <RefreshFailed />
      ) : home.data?.isPartial ? (
        <InlineAlert
          tone="warning"
          action={
            <Button variant="secondary" size="sm" loading={home.isFetching} onClick={retry}>
              {t('retry')}
            </Button>
          }
        >
          {t('homeSomeMissing')}
        </InlineAlert>
      ) : null}
      {cards ? <Cards cards={cards} childName={childName} /> : null}
    </HomeFrame>
  );
}

/** A card the call left out is not drawn: the role has none, or it could not be read, which is said once above. */
function Cards({ cards, childName }: { cards: HomeCards; childName?: string }) {
  const t = useWords();
  const now = useNow();
  const attendance = cards.attendanceCard;
  return (
    <>
      {cards.banners?.length ? <Banners banners={cards.banners} /> : null}
      <AdminTiles cards={cards} />
      <TeacherTiles lessons={cards.todayTimetable} diaryDue={cards.diaryDue} />
      <div className="grid items-start gap-4 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-2">
          {cards.weekAttendance ? <WeekAttendanceCard attendance={cards.weekAttendance} /> : null}
          {cards.feesSnapshot ? (
            <FeeTotals
              collected={cards.feesSnapshot.collected}
              pending={cards.feesSnapshot.pending}
              total={cards.feesSnapshot.total}
              percent={cards.feesSnapshot.collectedPercent}
              collectedLabel={t('homeFeesCollected')}
              pendingLabel={t('homeFeesDues')}
            />
          ) : null}
          {cards.actionRequired ? (
            <EnquiriesCard
              title={t('homeActionRequired')}
              empty={t('homeActionNone')}
              enquiries={cards.actionRequired}
            />
          ) : null}
          {cards.recentAdmissions ? (
            <EnquiriesCard
              title={t('homeRecentAdmissions')}
              empty={t('homeRecentAdmissionsNone')}
              enquiries={cards.recentAdmissions}
            />
          ) : null}
          {attendance && 'todayStatus' in attendance ? (
            <ChildAttendanceCard attendance={attendance} childName={childName ?? ''} />
          ) : null}
          {cards.todayTimetable ? (
            <TimetableCard lessons={cards.todayTimetable} now={now} ownWeek={childName === undefined} />
          ) : null}
          {attendance && 'section' in attendance ? <ClassAttendanceCard attendance={attendance} /> : null}
          {cards.recentMarks ? <MarksCard marks={cards.recentMarks} /> : null}
          {cards.recentDiaryEntries ? (
            <DiaryCard title={t('homeDiaryEntries')} entries={cards.recentDiaryEntries} />
          ) : null}
          {cards.diaryNotes ? (
            <DiaryCard title={t('homeDiaryNotes')} entries={cards.diaryNotes} byTeacher />
          ) : null}
          {cards.recentResults ? <ResultsCard results={cards.recentResults} /> : null}
        </div>
        {cards.upcomingEvents ? (
          <div className="min-w-0">
            <EventsCard events={cards.upcomingEvents} open={childName === undefined} />
          </div>
        ) : null}
      </div>
    </>
  );
}
