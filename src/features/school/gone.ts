import { ApiError } from '@/lib/api/api-error';

/** Whether a read or a write found the record not there (404). */
export const isGone = (error: unknown): boolean => error instanceof ApiError && error.code === 'NOT_FOUND';

/** For the `catch` of a delete: a record that is already gone is what the person wanted. */
export function rethrowUnlessGone(error: unknown): void {
  if (!isGone(error)) throw error;
}
