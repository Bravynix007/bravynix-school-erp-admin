import type { Me } from '@/lib/auth/auth-api';

/** First and last name, or the email while neither is set (API design 6.3). */
export function displayName({ person }: Me): string {
  return [person.firstName, person.lastName].filter(Boolean).join(' ') || person.email;
}
