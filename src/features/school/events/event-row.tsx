'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { StatusChip } from '@/components/ui/status-chip';
import { cn } from '@/lib/cn';
import { useLanguage } from '@/words/language';
import { useWords } from '@/words/words';
import { formatDay } from '../home/format';

/**
 * An event in a list: its first day, its title and what the creator wrote of it. With `href` the whole row opens the
 * event.
 */
export function EventRow({
  event,
  href,
  className,
}: {
  event: {
    startDate: string;
    title: string;
    durationLabel: string;
    venue: string | null;
    isHoliday: boolean;
  };
  href?: Route;
  /** The padding of a list's row, so that all of it opens the event. */
  className?: string;
}) {
  const t = useWords();
  const language = useLanguage();
  return (
    <div className={cn('relative flex items-start gap-3', href && 'hover:bg-sunken/50', className)}>
      <p className="w-14 shrink-0 rounded-md bg-sunken py-1 text-center">
        <span className="block text-h3 font-semibold tabular">
          {formatDay(event.startDate, language, { day: 'numeric' })}
        </span>{' '}
        <span className="block text-caption text-ink-secondary">
          {formatDay(event.startDate, language, { month: 'short' })}
        </span>
      </p>
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold break-words">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 hover:underline">
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </p>
        <p className="text-caption break-words text-ink-secondary">
          {[event.durationLabel, event.venue].filter(Boolean).join(' · ')}
        </p>
        {event.isHoliday ? <StatusChip tone="info" label={t('eventHolidayTag')} className="mt-1" /> : null}
      </div>
    </div>
  );
}
