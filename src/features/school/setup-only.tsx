'use client';

import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import type { RoleContext } from '@/lib/auth/auth-api';
import { ROLE, useMe } from '@/lib/auth/me';
import { useWords } from '@/words/words';

/** A page of some roles alone. Anyone else who types its address is told so; the API refuses them as well. */
function RoleOnly({ roles, children }: { roles: number[]; children: (role: RoleContext) => ReactNode }) {
  const t = useWords();
  const active = useMe().data?.session.activeContext;
  // The frame draws a page only once it knows who is signed in.
  if (!active) return null;
  if (!roles.includes(active.roleCode)) return <EmptyState title={t('errorForbidden')} />;
  return <>{children(active)}</>;
}

/** Pages of School setup, which is for the Owners and the Institution Admins (PRD 6.1), some for the Owners alone. */
export function SetupOnly({
  ownerOnly = false,
  children,
}: {
  ownerOnly?: boolean;
  children: (role: RoleContext) => ReactNode;
}) {
  const roles = ownerOnly ? [ROLE.societyOwner] : [ROLE.societyOwner, ROLE.institutionAdmin];
  return <RoleOnly roles={roles}>{children}</RoleOnly>;
}

/** Pages of the daily work of a school: its Owners, Institution Admins and Teachers or Staff (PRD 6.1). */
export function StaffOnly({ children }: { children: (role: RoleContext) => ReactNode }) {
  return (
    <RoleOnly roles={[ROLE.societyOwner, ROLE.institutionAdmin, ROLE.teacherStaff]}>{children}</RoleOnly>
  );
}

/** Pages a teacher has for the students of their own sections (PRD 6.1). */
export function TeacherOnly({ children }: { children: (role: RoleContext) => ReactNode }) {
  return <RoleOnly roles={[ROLE.teacherStaff]}>{children}</RoleOnly>;
}
