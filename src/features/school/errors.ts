import { ApiError } from '@/lib/api/api-error';
import type { Translate } from '@/words/words';
import { roleErrorMessage } from './roles';

/** Copy for a school page that reads records (API design 8); `notFound` is the page's own word for a 404. */
export function schoolErrorMessage(t: Translate, error: unknown, notFound?: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'FORBIDDEN') return t('errorForbidden');
    if (error.code === 'NOT_FOUND' && notFound) return notFound;
    if (error.code === 'CHILD_ACCESS_BLOCKED') return t('errorChildAccessBlocked');
  }
  return roleErrorMessage(t, error);
}
