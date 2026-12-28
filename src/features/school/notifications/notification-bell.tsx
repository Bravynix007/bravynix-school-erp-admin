'use client';

import { IconBell } from '@tabler/icons-react';
import Link from 'next/link';
import { useWords } from '@/words/words';
import { useReadInboxAgain, useUnreadCount } from './use-notifications';

/** The bell in the top bar: how many are unread, "9+" above nine, and the way to the inbox. */
export function NotificationBell() {
  const t = useWords();
  // A count that cannot be read keeps the last one: the bell is not worth an error on every page.
  const count = useUnreadCount().data ?? 0;
  const readInboxAgain = useReadInboxAgain();
  const name = count > 0 ? `${t('bellTooltip')}, ${t('bellUnread', { count })}` : t('bellTooltip');
  return (
    <Link
      href="/school/notifications"
      // Pressed on the inbox itself, where the link leads nowhere new.
      onClick={readInboxAgain}
      aria-label={name}
      title={t('bellTooltip')}
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-md text-ink hover:bg-sunken"
    >
      <IconBell size={22} stroke={1.5} aria-hidden="true" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-0 right-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] font-semibold text-on-primary forced-colors:border forced-colors:border-[CanvasText]"
        >
          {count > 9 ? '9+' : count}
        </span>
      ) : null}
    </Link>
  );
}
