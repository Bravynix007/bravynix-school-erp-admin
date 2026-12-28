'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { FullPageSpinner } from '@/components/shell/full-page-spinner';
import { ServerUnreachable } from '@/components/shell/server-unreachable';
import { SessionEnded } from '@/components/shell/session-ended';
import { ApiError } from '@/lib/api/api-error';
import type { Me } from '@/lib/auth/auth-api';
import { destinationFor, useMe } from '@/lib/auth/me';
import { useSession, type SessionEndReason } from '@/lib/auth/session';

/**
 * Pages for some of the people who sign in. Nothing of a page is drawn until the session and the role are known, so
 * someone else's address goes straight to the person's own page. In a static export the guard runs in the browser; the
 * API is the security boundary and refuses every call regardless.
 */
export function RequireAudience({
  allows,
  endedMessage,
  children,
}: {
  allows(me: Me): boolean;
  /** Why the session ended, where the pages word it differently from the console. */
  endedMessage?(reason: SessionEndReason): string;
  children(me: Me): ReactNode;
}) {
  const { state } = useSession();
  const me = useMe();
  const router = useRouter();
  const signedIn = state.status === 'signed-in';
  const elsewhere = signedIn && me.data && !allows(me.data) ? destinationFor(me.data) : null;

  useEffect(() => {
    if (state.status === 'signed-out') router.replace('/login');
    else if (elsewhere) router.replace(elsewhere);
  }, [state.status, elsewhere, router]);

  if (state.status === 'ended') {
    return <SessionEnded reason={state.reason} message={endedMessage?.(state.reason)} />;
  }
  if (state.status === 'unreachable') {
    return <ServerUnreachable retryAfterSeconds={state.retryAfterSeconds} />;
  }
  if (signedIn && !me.data && me.isError) {
    return (
      <ServerUnreachable
        retryAfterSeconds={me.error instanceof ApiError ? me.error.retryAfterSeconds : null}
        onRetry={() => void me.refetch()}
      />
    );
  }
  if (!signedIn || !me.data || elsewhere) return <FullPageSpinner />;
  return <>{children(me.data)}</>;
}
