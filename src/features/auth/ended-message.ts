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

/** For pages in the person's language; the console has its own English words. */
export function useEndedMessage(): (reason: SessionEndReason) => string {
  const t = useWords();
  return (reason) => t(ENDED[reason] as 'sessionEndedGeneric');
}
