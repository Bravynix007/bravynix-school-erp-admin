'use client';

import type { ReactNode } from 'react';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import type { LinkedChild, Me, RoleContext } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import {
  InstitutionSwitcher,
  NoInstitution,
  useChosenInstitution,
} from '../institutions/institution-switcher';
import { useRememberedChoice } from '../remembered-choice';
import { BlockedNotice, SocietyBlocks } from './blocks-notice';
import { HomeFrame, ScopedHome } from './home-cards';

/**
 * Home for every school role (PRD 6.1), as in the app: an Owner or an Admin looks at one Institution at a time, a
 * teacher at their own, a parent at one child at a time.
 */
export function HomeScreen({ me }: { me: Me }) {
  const active = me.session.activeContext;
  if (!active) return null;
  const notices = (
    <>
      <BlockedNotice active={active} />
      {active.roleCode === ROLE.societyOwner ? (
        // One per Society, so switching Society reads that Society's blocks.
        <SocietyBlocks key={active.societyId} societyName={active.societyName ?? ''} />
      ) : null}
    </>
  );
  // Every call of a blocked role is refused, so there is nothing to read.
  if (active.isBlocked) return <HomeFrame me={me} lead={notices} />;
  if (active.roleCode === ROLE.studentParent) {
    return <ChildHome me={me} linked={active.children ?? []} notices={notices} />;
  }
  if (active.roleCode === ROLE.teacherStaff) {
    return active.homeInstitutionId ? (
      <ScopedHome me={me} scope={{ institutionId: active.homeInstitutionId }} lead={notices} />
    ) : (
      <HomeFrame me={me} lead={notices} />
    );
  }
  return (
    <InstitutionHome
      // Another role or Society has its own choice of Institution.
      key={`${active.roleCode}:${active.societyId}`}
      me={me}
      active={active}
      notices={notices}
    />
  );
}

function InstitutionHome({ me, active, notices }: { me: Me; active: RoleContext; notices: ReactNode }) {
  const { query, selected, choose } = useChosenInstitution(active.societyId);
  if (!selected) {
    return (
      <HomeFrame me={me} lead={notices}>
        <NoInstitution query={query} />
      </HomeFrame>
    );
  }
  return (
    <ScopedHome
      me={me}
      scope={{ institutionId: selected.id }}
      lead={
        <>
          <InstitutionSwitcher list={query.data ?? []} selected={selected} onChoose={choose} />
          {notices}
        </>
      }
    />
  );
}

/** The child to start on: one whose data is open, and not one who left and only owes fees. */
function firstChild(linked: LinkedChild[]): LinkedChild | undefined {
  return (
    linked.find((child) => !child.isBlocked && !child.feesOnly) ??
    linked.find((child) => !child.isBlocked) ??
    linked[0]
  );
}

function ChildHome({ me, linked, notices }: { me: Me; linked: LinkedChild[]; notices: ReactNode }) {
  const t = useWords();
  const [selected, choose] = useRememberedChoice(
    'child',
    linked,
    (child) => child.studentId,
    firstChild(linked),
  );
  if (!selected) return <HomeFrame me={me} lead={notices} />;
  const detail = (child: LinkedChild) => {
    const placed = [child.className, child.sectionName].filter(Boolean).join(' - ');
    return placed
      ? t('childDetail', { classSection: placed, institution: child.institutionName })
      : `${child.institutionName} · ${t('childNoClass')}`;
  };
  const name = (child: LinkedChild) => [child.firstName, child.lastName].filter(Boolean).join(' ');
  const lead = (
    <>
      <Select
        label={t('childSwitchTitle')}
        value={selected.studentId}
        onChange={(event) => choose(event.target.value)}
        options={linked.map((child) => ({ value: child.studentId, label: name(child) }))}
        hint={detail(selected)}
        className="max-w-md"
      />
      {selected.isBlocked ? (
        <InlineAlert tone="error">{t('blockedChildNotice', { child: selected.firstName })}</InlineAlert>
      ) : selected.feesOnly ? (
        <InlineAlert tone="info">{t('webChildFeesOnly', { child: selected.firstName })}</InlineAlert>
      ) : null}
      {notices}
    </>
  );
  return selected.isBlocked || selected.feesOnly ? (
    <HomeFrame me={me} lead={lead} />
  ) : (
    <ScopedHome
      // A new child is a new page: nothing of the last one stays.
      key={selected.studentId}
      me={me}
      scope={{ studentId: selected.studentId }}
      childName={selected.firstName}
      lead={lead}
    />
  );
}
