import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Mono } from '@/components/ui/mono';
import { formatInstant } from '@/lib/format/date';
import { DeletionStatusChip } from './deletion-status-chip';
import type { SocietyDetail } from './types';

/**
 * What is left of a deleted Society (PRD 9.10): its name and code, the names of its schools and when its data went,
 * kept so that BravyNix's billing records still point at something. Nothing can be done with it.
 */
export function DeletedSociety({ society }: { society: SocietyDetail }) {
  return (
    <>
      <PageHeader
        title={society.name}
        breadcrumb={
          <Breadcrumbs items={[{ label: 'Societies', href: '/societies' }, { label: society.name }]} />
        }
        status={<DeletionStatusChip record={society} />}
        meta={<Mono>{society.code}</Mono>}
      />
      <div className="flex flex-col gap-4">
        <InlineAlert tone="info">
          All data of this Society was deleted
          {society.deletedAt ? ` on ${formatInstant(society.deletedAt)}` : ''}. Only its name, its code and
          the names of its schools are kept, for BravyNix’s billing records.
        </InlineAlert>
        {society.institutions.length > 0 ? (
          <section aria-label="Schools" className="flex flex-col gap-3">
            <h2 className="text-h3 font-semibold">Schools</h2>
            <ul className="divide-y divide-line-subtle rounded-lg border border-line bg-surface">
              {society.institutions.map((institution) => (
                <li key={institution.id} className="px-4 py-3 break-words">
                  {institution.name}{' '}
                  <Mono className="text-caption text-ink-secondary">{institution.code}</Mono>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
