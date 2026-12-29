'use client';

import type { ReactNode } from 'react';
import { OfflineBand } from '@/components/ui/offline-band';
import { Sidebar } from '@/components/shell/sidebar';
import { SkipLink } from '@/components/shell/skip-link';
import { TopBar } from '@/components/shell/top-bar';
import { navigation } from '@/config/navigation';
import { RequireAudience } from '@/features/auth/require-audience';
import { ROLE } from '@/lib/auth/me';

/** Every Super Admin page. */
export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SkipLink />
      <RequireAudience allows={(me) => me.userType === ROLE.superAdmin}>
        {() => (
          <div className="flex min-h-dvh">
            <Sidebar brand="BravyNix Console" label="Main" groups={navigation} />
            <div className="flex min-w-0 flex-1 flex-col">
              <OfflineBand />
              <TopBar />
              <main
                id="content"
                tabIndex={-1}
                className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none md:px-6 lg:px-8 lg:py-8"
              >
                {children}
              </main>
            </div>
          </div>
        )}
      </RequireAudience>
    </>
  );
}
