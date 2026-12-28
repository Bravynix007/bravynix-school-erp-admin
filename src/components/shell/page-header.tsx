import type { ReactNode } from 'react';

/** Breadcrumb → h1 + status → meta → actions on the right (DESIGN.md 8). */
export function PageHeader({
  leading,
  title,
  breadcrumb,
  meta,
  status,
  actions,
}: {
  /** Something before the title, such as the logo of the school it names. */
  leading?: ReactNode;
  title: string;
  breadcrumb?: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {breadcrumb ? <div className="mb-1 text-caption text-ink-tertiary">{breadcrumb}</div> : null}
        <div className="flex items-center gap-3">
          {leading}
          {/* The chips drop below a title too long to share its line. */}
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 text-h1 font-semibold tracking-[-0.005em] break-words">{title}</h1>
            {status}
          </div>
        </div>
        {meta ? <div className="mt-1 text-caption text-ink-secondary">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
