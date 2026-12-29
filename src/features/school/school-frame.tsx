'use client';

import { useState, type ReactNode } from 'react';
import { Brand } from '@/components/shell/brand';
import { NavDrawer, Sidebar } from '@/components/shell/sidebar';
import { OfflineBand } from '@/components/ui/offline-band';
import type { Me } from '@/lib/auth/auth-api';
import { useWords } from '@/words/words';
import { useAccountLanguage } from './account-language';
import { schoolNavigation } from './school-navigation';
import { SchoolTopBar } from './school-top-bar';

/** Around every school page: the navigation, the top bar and the page. */
export function SchoolFrame({ me, children }: { me: Me; children: ReactNode }) {
  useAccountLanguage(me.person.preferredLanguage);
  const t = useWords();
  const [menuOpen, setMenuOpen] = useState(false);
  const nav = {
    brand: <Brand />,
    label: t('webMainNavigation'),
    groups: schoolNavigation(t, me.session.activeContext?.roleCode),
  };
  return (
    <div className="flex min-h-dvh">
      <Sidebar {...nav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBand />
        <SchoolTopBar me={me} onMenu={() => setMenuOpen(true)} />
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none md:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
      <NavDrawer {...nav} open={menuOpen} onClose={() => setMenuOpen(false)} />
    </div>
  );
}
