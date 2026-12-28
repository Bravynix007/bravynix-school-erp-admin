'use client';

import {
  IconBell,
  IconBook2,
  IconCalendarEvent,
  IconCash,
  IconChartBar,
  IconChecklist,
  IconClipboardCheck,
  IconClipboardText,
  IconReceipt,
  IconSpeakerphone,
  IconUserPlus,
  type Icon,
} from '@tabler/icons-react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { formatInstant } from '@/lib/format/date';
import { useWords } from '@/words/words';
import type { Notice } from './types';

const ICONS: Record<number, Icon> = {
  1: IconChecklist,
  2: IconBook2,
  3: IconCalendarEvent,
  4: IconClipboardText,
  5: IconReceipt,
  6: IconUserPlus,
  7: IconClipboardCheck,
  8: IconSpeakerphone,
  9: IconChartBar,
  10: IconCash,
};

/** One notice, read in full. An unread one is marked read when it is pressed. */
export function NoticeRow({
  notice,
  takeFocus,
  onRead,
}: {
  notice: Notice;
  /** The first of the rows Load more brought: the keyboard carries on from here. */
  takeFocus: boolean;
  onRead: () => void;
}) {
  const t = useWords();
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (takeFocus) row.current?.focus();
  }, [takeFocus]);
  const NoticeIcon = ICONS[notice.category] ?? IconBell;
  const when = formatInstant(notice.createdAt);
  const content = (
    <>
      <NoticeIcon size={22} stroke={1.5} aria-hidden="true" className="shrink-0 text-primary" />
      <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
        <span className={cn('text-body', notice.isRead ? 'font-medium' : 'font-bold')}>{notice.title}</span>
        {notice.body ? <span className="text-body whitespace-pre-line">{notice.body}</span> : null}
        <span className="mt-1 text-caption text-ink-secondary">
          {notice.senderDisplayName ? t('inboxFrom', { sender: notice.senderDisplayName, when }) : when}
        </span>
      </span>
      {notice.isRead ? null : (
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary forced-colors:bg-[CanvasText]">
          <span className="sr-only">{t('inboxUnread')}</span>
        </span>
      )}
    </>
  );
  const shape = 'flex w-full items-start gap-3 px-5 py-4 text-left';
  return (
    // Takes the focus of a button that goes away (this row's own, or Load more), so a keyboard user keeps their place.
    <li ref={row} tabIndex={-1}>
      {notice.isRead ? (
        <div className={shape}>{content}</div>
      ) : (
        <button
          type="button"
          className={cn(shape, 'rounded-[inherit] hover:bg-sunken')}
          onClick={() => {
            row.current?.focus();
            onRead();
          }}
        >
          {content}
        </button>
      )}
    </li>
  );
}
