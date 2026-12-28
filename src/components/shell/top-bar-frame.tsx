'use client';

import { IconLogout } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth/session';
import { env } from '@/lib/env';

/** 64 px white bar over every signed-in page (DESIGN.md 8, 9). */
export function TopBarFrame({ children }: { children: ReactNode }) {
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line-subtle bg-surface px-6 py-2 lg:px-8">
      {children}
    </header>
  );
}

/** Which environment this is; nothing in production. */
export function EnvBadge() {
  return env.NEXT_PUBLIC_APP_ENV !== 'production' ? (
    <span className="rounded-sm bg-sunken px-2 py-0.5 font-mono text-caption text-ink-secondary uppercase">
      {env.NEXT_PUBLIC_APP_ENV}
    </span>
  ) : null;
}

/** Ends the session, and says so when the server could not be told: the person then stays signed in. */
export function SignOutButton({ label, failedMessage }: { label: string; failedMessage: string }) {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      {failed ? (
        <p role="alert" className="text-caption text-error">
          {failedMessage}
        </p>
      ) : null}
      <Button
        variant="secondary"
        size="sm"
        loading={busy}
        icon={<IconLogout size={16} aria-hidden="true" />}
        onClick={async () => {
          setBusy(true);
          setFailed(false);
          try {
            await signOut();
          } catch {
            setFailed(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
      </Button>
    </>
  );
}
