import { loginErrorMessage } from '@/features/auth/login-errors';
import { ApiError } from '@/lib/api/api-error';
import type { RoleContext } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import type { Translate, WordKey } from '@/words/words';

const TITLES: Record<number, WordKey> = {
  [ROLE.superAdmin]: 'roleSuperAdmin',
  [ROLE.societyOwner]: 'roleSocietyOwner',
  [ROLE.institutionAdmin]: 'roleInstitutionAdmin',
  [ROLE.teacherStaff]: 'roleTeacherStaff',
  [ROLE.studentParent]: 'roleStudentParent',
};

/** The role's name as people see it (PRD 3.2). */
export function roleTitle(t: Translate, roleCode: number): string {
  return t(TITLES[roleCode] as 'roleSocietyOwner');
}

export function sameRole(a: RoleContext, b: RoleContext | null): boolean {
  return b !== null && a.roleCode === b.roleCode && a.societyId === b.societyId;
}

/** Copy for the codes AUTH-06 adds (API design 10.4); the rest reads as at sign-in. */
export function roleErrorMessage(t: Translate, error: unknown): string {
  if (!(error instanceof ApiError)) return t('errorGeneric');
  switch (error.code) {
    case 'CONTEXT_NOT_AVAILABLE':
      return t('errorContextNotAvailable');
    case 'ACCESS_BLOCKED':
      return t('errorAccessBlocked');
    // 423 (API design 6.5): `details.section` says which group is blocked; Owners are told to ask BravyNix.
    case 'SECTION_BLOCKED':
      return error.details.section === 'owners' ? t('errorSectionBlockedOwners') : t('errorSectionBlocked');
    default:
      return loginErrorMessage(t, error);
  }
}
