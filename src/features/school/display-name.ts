import type { Me } from '@/lib/auth/auth-api';

/** First and last name, whichever of the two are set. */
export function fullName({ firstName, lastName }: { firstName: string | null; lastName: string | null }) {
  return [firstName, lastName].filter(Boolean).join(' ');
}

/** First and last name, or the email while neither is set (API design 6.3). */
export function displayName({ person }: Me): string {
  return fullName(person) || person.email;
}
