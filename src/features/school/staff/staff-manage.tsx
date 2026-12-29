'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { AccessCard } from '../access-card';
import { DeactivateDialog } from '../deactivate-dialog';
import { fullName } from '../display-name';
import { useSchoolToast } from '../toast';
import { STAFF_ERRORS } from './errors';
import type { StaffMember } from './types';
import { useDeactivateStaff, useStaffAccess } from './use-staff';

/** STF-06 and STF-07: the staff member's access to the app as staff of this Society. */
export function StaffAccessCard({ member }: { member: StaffMember }) {
  const t = useWords();
  const change = useStaffAccess(member.id);
  const name = fullName(member);
  return (
    <AccessCard
      blocked={member.isBlocked}
      change={change}
      errors={{
        ...STAFF_ERRORS,
        // An Institution Admin cannot stop a fellow Admin; only the Society Owner can.
        FORBIDDEN: 'errorStaffBlockForbidden',
        INVALID_STATE: 'errorStaffAccessState',
      }}
      words={{
        title: t('staffSettingsAccess'),
        active: t('staffSettingsActive'),
        blocked: t('staffSettingsBlockedMessage'),
        blockAction: t('staffBlockAction'),
        unblockAction: t('staffUnblockAction'),
        blockTitle: t('staffBlockTitle', { name }),
        blockMessage: t('staffBlockMessage'),
        unblockTitle: t('staffUnblockTitle', { name }),
        unblockMessage: t('staffUnblockMessage'),
        blockDone: t('staffBlockDone', { name }),
        unblockDone: t('staffUnblockDone', { name }),
      }}
    />
  );
}

/**
 * STF-05, with what it takes away said before it is done. It stays on the page once they are deactivated, though its
 * button goes: the profile is read again before the change is reported done.
 */
export function StaffDeactivation({ member, onClosed }: { member: StaffMember; onClosed: () => void }) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const deactivate = useDeactivateStaff(member.id);
  const attempt = useGuardedWrite();
  const [asking, setAsking] = useState(false);
  const name = fullName(member);
  return (
    <>
      {member.status === 1 ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              deactivate.reset();
              setAsking(true);
            }}
          >
            {t('staffDeactivate')}
          </Button>
        </div>
      ) : null}
      <DeactivateDialog
        open={asking}
        title={t('staffDeactivateTitle', { name })}
        consequence={t('staffDeactivateMessage')}
        confirmLabel={t('staffDeactivate')}
        pending={deactivate.isPending}
        error={deactivate.error}
        words={STAFF_ERRORS}
        onCancel={() => {
          setAsking(false);
          // The button that opened it may be gone.
          onClosed();
        }}
        onConfirm={() =>
          attempt(
            (settled) => deactivate.mutate(undefined, settled),
            () => {
              toast(t('staffDeactivated', { name }));
              router.push('/school/staff');
            },
          )
        }
      />
    </>
  );
}
