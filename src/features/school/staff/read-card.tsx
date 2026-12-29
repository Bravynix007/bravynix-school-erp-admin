'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';

/** What a card needs to have read before it can be worked. */
export interface CardRead {
  /** It has all been read: the card's content is shown. */
  ready: boolean;
  /** Why it could not be read; `null` while it is being read, and once it is ready. */
  error: unknown;
  /** What is shown was read earlier, and reading it again failed. */
  stale: boolean;
  retry: () => void;
}

/** A card of a staff member's page that reads its own lists first, with loading and Try again of its own. */
export function ReadCard({
  title,
  helper,
  read,
  children,
}: {
  title: string;
  helper: string;
  read: CardRead;
  children: ReactNode;
}) {
  const t = useWords();
  // A Try again that works goes away, and the keyboard with it. On a first read nothing is moved.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();
  const [retried, setRetried] = useState(false);
  useEffect(() => {
    if (retried && read.ready) rescue();
  }, [retried, read.ready, rescue]);

  let body = children;
  if (!read.ready) {
    body = read.error ? (
      <ReadFailed
        error={read.error}
        onRetry={() => {
          setRetried(true);
          read.retry();
        }}
      />
    ) : (
      <div role="status" aria-label={t('loading')}>
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <DetailCard title={title}>
      <div ref={panel} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
        <p className="text-caption text-ink-secondary">{helper}</p>
        {read.ready && read.stale ? <RefreshFailed /> : null}
        {body}
      </div>
    </DetailCard>
  );
}
