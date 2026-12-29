import type { ReactNode } from 'react';
import type { KeyValueItem } from '@/components/ui/key-value-list';

/** One block of a record's page. */
export function DetailCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      {title ? <h2 className="mb-4 text-h3 font-semibold">{title}</h2> : null}
      {children}
    </div>
  );
}

/** The rows of `entries` that have something to show. */
export function given(entries: [label: string, value: ReactNode][]): KeyValueItem[] {
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

export function phoneText(phone: { countryCode: string; number: string } | null): string | null {
  return phone ? `+${phone.countryCode} ${phone.number}` : null;
}
