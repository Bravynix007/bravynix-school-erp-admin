'use client';

import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import type { RoleContext } from '@/lib/auth/auth-api';
import { ROLE, useMe } from '@/lib/auth/me';
import { useWords } from '@/words/words';

/**
 * Pages of School setup, which is for the Owners and the Institution Admins (PRD 6.1), some for the Owners alone.
 * Anyone else who types the address is told so; the API refuses them as well.
 */
export function SetupOnly({
  ownerOnly = false,
  children,
}: {
  ownerOnly?: boolean;
  children: (role: RoleContext) => ReactNode;
}) {
  const t = useWords();
  const active = useMe().data?.session.activeContext;
  // The frame draws a page only once it knows who is signed in.
  if (!active) return null;
  const allowed =
    active.roleCode === ROLE.societyOwner || (!ownerOnly && active.roleCode === ROLE.institutionAdmin);
  if (!allowed) {
    return <EmptyState title={t('errorForbidden')} />;
  }
  return <>{children(active)}</>;
}
