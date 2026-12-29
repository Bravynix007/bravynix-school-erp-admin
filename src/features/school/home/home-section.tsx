import type { Route } from 'next';
import Link from 'next/link';
import { Children, useId, type ReactNode } from 'react';

/** One block of Home: a title over its rows, or `empty` when there are none. Each child is one row. */
export function HomeSection({
  title,
  empty,
  more,
  children,
}: {
  title: string;
  empty?: string;
  /** Where the whole of it is, under the rows. */
  more?: { href: Route; label: string };
  children: ReactNode;
}) {
  const id = useId();
  const rows = Children.toArray(children);
  return (
    <section aria-labelledby={id} className="rounded-xl border border-line bg-surface p-5">
      <h2 id={id} className="text-h3 font-semibold break-words">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-body text-ink-secondary">{empty}</p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-line-subtle">
          {rows.map((row, index) => (
            <li key={index} className="min-w-0 py-3 last:pb-0">
              {row}
            </li>
          ))}
        </ul>
      )}
      {more ? (
        <Link
          href={more.href}
          // Each says which block it is the whole of.
          aria-label={`${more.label}: ${title}`}
          className="mt-3 inline-block text-label font-semibold break-words text-primary hover:underline"
        >
          {more.label}
        </Link>
      ) : null}
    </section>
  );
}
