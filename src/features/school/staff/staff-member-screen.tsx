'use client';

import { useEffect, useRef } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { LinkButton } from '@/components/ui/link-button';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { ROLE } from '@/lib/auth/me';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { NotifyButton } from '../announcements/notify-button';
import { AUDIENCE } from '../announcements/types';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { fullName } from '../display-name';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { STAFF_ERRORS } from './errors';
import { StaffInstitutions, StaffSubjects } from './staff-choices';
import { StaffClassTeacher } from './staff-class-teacher';
import { StaffDetails } from './staff-details';
import { StaffDocuments } from './staff-documents';
import { editStaffHref } from './staff-href';
import { StaffIdentity } from './staff-identity';
import { StaffAdminAccess } from './staff-admin-access';
import { StaffAccessCard, StaffDeactivation } from './staff-manage';
import { StaffTeaching } from './staff-teaching';
import { StaffPhoto } from './staff-photo';
import type { StaffMember } from './types';
import { useStaffMember } from './use-staff';

/** School setup → Teachers / Staff → one staff member (STF-03), for Owners and Institution Admins. */
export function StaffMemberScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <ChosenRecord notFound={t('errorStaffNotFound')}>
          {(id) => <OneMember id={id} owner={role.roleCode === ROLE.societyOwner} />}
        </ChosenRecord>
      )}
    </SetupOnly>
  );
}

function StaffTrail({ name }: { name: string }) {
  const t = useWords();
  return (
    <Breadcrumbs
      label={t('webBreadcrumb')}
      items={[{ label: t('staffTitle'), href: '/school/staff' }, { label: name }]}
    />
  );
}

function OneMember({
  id,
  owner,
}: {
  id: string;
  /** The Society Owner is signed in, who has parts of the page to themselves. */
  owner: boolean;
}) {
  const t = useWords();
  const query = useStaffMember(id);
  // One that the person no longer reaches is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  if (!query.data || gone) {
    return (
      <>
        <PageHeader
          title={t('staffProfileTitle')}
          breadcrumb={<StaffTrail name={t('staffProfileTitle')} />}
        />
        {query.isError ? (
          <ReadFailed error={query.error} words={STAFF_ERRORS} onRetry={() => void query.refetch()} />
        ) : (
          <CardsSkeleton />
        )}
      </>
    );
  }
  return <Profile member={query.data} stale={query.isError} owner={owner} />;
}

function Profile({
  member,
  stale,
  owner,
}: {
  member: StaffMember;
  /** Reading it again failed. */
  stale: boolean;
  owner: boolean;
}) {
  const t = useWords();
  const name = fullName(member);
  const active = member.status === 1;
  // Deactivated, here or by someone else: the cards with buttons go, and the keyboard with them.
  const [page, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) keepFocus();
    wasActive.current = active;
  }, [active, keepFocus]);
  return (
    <>
      <PageHeader
        // A deactivated record cannot be edited or told anything (STF-04 and ANN-01 are 404).
        actions={
          active ? (
            <>
              <NotifyButton target={{ audience: AUDIENCE.staffMember, id: member.id, name }} />
              <LinkButton href={editStaffHref(member.id)}>{t('staffEditTitle')}</LinkButton>
            </>
          ) : undefined
        }
        // An active member's photo has a card of its own below, where it is changed.
        leading={active ? undefined : <PersonAvatar name={name} photoFileId={member.photoFileId} size="lg" />}
        title={name}
        breadcrumb={<StaffTrail name={name} />}
        status={
          active && !member.isBlocked ? undefined : (
            <>
              {active ? null : <StatusChip tone="neutral" label={t('studentProfileDeactivated')} />}
              {member.isBlocked ? <StatusChip tone="error" label={t('staffBlocked')} /> : null}
            </>
          )
        }
      />
      <div ref={page} tabIndex={-1} className="flex max-w-3xl flex-col gap-4 rounded-md">
        {stale ? <RefreshFailed /> : null}
        {active ? <StaffPhoto member={member} /> : null}
        <StaffDetails member={member} />
        <StaffIdentity member={member} />
        {/* A deactivated member can be given nothing (STF-08 and STF-10 are 404). */}
        {active ? <StaffSubjects member={member} /> : null}
        {active && owner ? <StaffInstitutions member={member} /> : null}
        {active ? <StaffClassTeacher member={member} /> : null}
        {active ? <StaffTeaching member={member} /> : null}
        {active && owner ? <StaffAdminAccess member={member} /> : null}
        <StaffDocuments member={member} manage={active} />
        {/* A deactivated member's access is not changed (STF-06 and STF-07 are 404). */}
        {active ? <StaffAccessCard member={member} /> : null}
        <StaffDeactivation member={member} onClosed={keepFocus} />
      </div>
    </>
  );
}
