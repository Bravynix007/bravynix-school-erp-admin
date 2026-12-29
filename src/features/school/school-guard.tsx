'use client';

import type { ReactNode } from 'react';
import { useEndedMessage } from '@/features/auth/ended-message';
import { RequireAudience } from '@/features/auth/require-audience';
import type { Me } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';

/** Pages for school users. A Super Admin is sent to the dashboard. */
export function RequireSchoolUser({
  withRole,
  children,
}: {
  /** The page needs a role in use; without one the person chooses first. */
  withRole: boolean;
  children(me: Me): ReactNode;
}) {
  const endedMessage = useEndedMessage();
  return (
    <RequireAudience
      allows={(me) => me.userType !== ROLE.superAdmin && (!withRole || me.session.activeContext !== null)}
      endedMessage={endedMessage}
    >
      {children}
    </RequireAudience>
  );
}
