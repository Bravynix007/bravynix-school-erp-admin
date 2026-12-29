'use client';

import { IconMenu2 } from '@tabler/icons-react';
import { EnvBadge, SignOutButton, TopBarFrame } from '@/components/shell/top-bar-frame';
import type { Me } from '@/lib/auth/auth-api';
import { useWords } from '@/words/words';
import { AccountLanguageSelect } from './account-language';
import { displayName } from './display-name';
import { NotificationBell } from './notifications/notification-bell';
import { ActiveRole } from './role-switcher';

/** The school pages' top bar: the Society, who is signed in and as what, their language and sign-out. */
export function SchoolTopBar({ me, onMenu }: { me: Me; onMenu(): void }) {
  const t = useWords();
  return (
    <TopBarFrame>
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          aria-label={t('webMenu')}
          className="-ml-2 inline-flex size-10 shrink-0 items-center justify-center rounded-md text-ink hover:bg-sunken lg:hidden"
        >
          <IconMenu2 size={22} aria-hidden="true" />
        </button>
        <span className="min-w-0 text-h3 font-semibold break-words">
          {me.session.activeContext?.societyName ?? 'Bravynix ERP'}
        </span>
        <EnvBadge />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span className="min-w-0 text-label break-words text-ink">{displayName(me)}</span>
        <ActiveRole me={me} />
        <AccountLanguageSelect />
        <NotificationBell />
        <SignOutButton label={t('logOut')} failedMessage={t('errorNetwork')} />
      </div>
    </TopBarFrame>
  );
}
