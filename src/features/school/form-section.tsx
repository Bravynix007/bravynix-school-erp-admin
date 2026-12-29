import type { ReactNode } from 'react';

/** One titled block of a page-long form, its fields two to a row where there is room. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      <h2 className="mb-4 text-h3 font-semibold">{title}</h2>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </div>
  );
}
