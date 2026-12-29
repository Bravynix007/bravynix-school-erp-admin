import { IconChevronRight, type TablerIcon } from '@tabler/icons-react';
import type { Route } from 'next';
import Link from 'next/link';

/** A row of a profile that opens another page about the same record. */
export function RecordLink({ href, icon: Icon, label }: { href: Route; icon: TablerIcon; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl border border-line bg-surface px-6 py-4 transition-colors hover:border-line-strong hover:bg-row-hover"
    >
      <Icon size={20} aria-hidden="true" className="shrink-0 text-primary" />
      <span className="min-w-0 grow text-body font-semibold break-words">{label}</span>
      <IconChevronRight size={20} aria-hidden="true" className="shrink-0 text-ink-secondary" />
    </Link>
  );
}
