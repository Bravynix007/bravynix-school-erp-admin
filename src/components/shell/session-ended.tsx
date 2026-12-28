'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { SessionEndReason } from '@/lib/auth/session';
import { useWords } from '@/words/words';

/** One line per `reason` in API design 6.4, as the console words it. */
const copy: Record<SessionEndReason, string> = {
  expired: 'Your session ended after 12 hours.',
  signed_out: 'You signed out in another tab.',
  signed_out_elsewhere: 'You were signed out from another device.',
  blocked: 'This account is blocked.',
  admin_revoked: 'Your access was changed by a Super Admin.',
  email_changed: 'The email address for this account was changed. Sign in with the new address.',
  unknown: 'Your session has ended.',
};

/** Full-screen card with the reason and "Sign in again" (DESIGN.md 16). */
export function SessionEnded({ reason, message }: { reason: SessionEndReason; message?: string }) {
  const router = useRouter();
  const t = useWords();
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-line bg-surface p-8 shadow-lg">
        <h1 className="text-h2 font-semibold">{t('webSessionEnded')}</h1>
        <p className="mt-2 text-body text-ink-secondary">{message ?? copy[reason]}</p>
        <Button className="mt-6 w-full" onClick={() => router.replace('/login')}>
          {t('webSignInAgain')}
        </Button>
      </div>
    </main>
  );
}
