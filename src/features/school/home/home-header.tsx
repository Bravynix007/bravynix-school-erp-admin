'use client';

import { EntityAvatar } from '@/components/ui/entity-avatar';
import { StatusChip } from '@/components/ui/status-chip';
import type { Me } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import { todayIst } from '@/lib/format/date';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { roleTitle } from '../roles';
import { formatDay, schoolMinute } from './format';
import type { HomeCards } from './types';

/**
 * "Good morning" and the person's name, with today's date and, once the cards are read, their role and the school's
 * logo. The hour and the date are IST.
 */
export function HomeHeader({ me, cards, now }: { me: Me; cards: HomeCards | undefined; now: Date }) {
  const t = useWords();
  const language = useLanguage();
  const hour = Math.floor(schoolMinute(now) / 60);
  const greeting = t(
    hour < 12 ? 'homeGreetingMorning' : hour < 17 ? 'homeGreetingAfternoon' : 'homeGreetingEvening',
  );
  const name = cards?.greeting?.firstName || me.person.firstName || me.person.email;
  const day = cards?.greeting?.date ?? todayIst(now);
  const active = me.session.activeContext;
  const led =
    cards?.attendanceCard && 'section' in cards.attendanceCard ? cards.attendanceCard.section : null;
  const logo = cards?.greeting?.logoUrl;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="break-words">
          <span className="block text-body text-ink-secondary">{greeting}</span>{' '}
          <span className="block text-h1 font-semibold tracking-[-0.005em]">{name}</span>
        </h1>
        <p className="mt-1 text-caption text-ink-secondary">
          {formatDay(day, language, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
        {cards?.greeting && active ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusChip
              tone="neutral"
              label={
                active.roleCode === ROLE.teacherStaff
                  ? t('roleTeacher')
                  : active.roleCode === ROLE.studentParent
                    ? t('roleParent')
                    : roleTitle(t, active.roleCode)
              }
            />
            {led && active.roleCode === ROLE.teacherStaff ? (
              <StatusChip
                tone="info"
                label={t('homeClassTeacher', { section: `${led.className} ${led.name}` })}
                className="h-auto whitespace-normal"
              />
            ) : null}
          </div>
        ) : null}
      </div>
      {logo ? <EntityAvatar name={t('homeSchoolLogo')} imageUrl={logo} shape="square" size="lg" /> : null}
    </div>
  );
}
