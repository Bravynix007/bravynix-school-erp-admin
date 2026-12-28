'use client';

import type { ReactNode } from 'react';
import { RequireAudience } from '@/features/auth/require-audience';
import type { Me } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import type { SessionEndReason } from '@/lib/auth/session';
import { useWords, type WordKey } from '@/words/words';

/** The app's words for why a session ended (API design 6.4). */
const ENDED: Record<SessionEndReason, WordKey> = {
  expired: 'sessionEndedExpired',
  signed_out: 'sessionEndedGeneric',
  signed_out_elsewhere: 'sessionEndedElsewhere',
  blocked: 'sessionEndedBlocked',
  admin_revoked: 'sessionEndedAdminRevoked',
  email_changed: 'sessionEndedEmailChanged',
  unknown: 'sessionEndedGeneric',
};

/** Pages for school users. A Super Admin is sent to the dashboard. */
export function RequireSchoolUser({
  withRole,
  children,
}: {
  /** The page needs a role in use; without one the person chooses first. */
  withRole: boolean;
  children(me: Me): ReactNode;
}) {
  const t = useWords();
  return (
    <RequireAudience
      allows={(me) => me.userType !== ROLE.superAdmin && (!withRole || me.session.activeContext !== null)}
      endedMessage={(reason) => t(ENDED[reason] as 'sessionEndedGeneric')}
    >
      {children}
    </RequireAudience>
  );
}
