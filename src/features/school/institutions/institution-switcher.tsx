'use client';

import type { ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { useRememberedChoice } from '../remembered-choice';
import type { InstitutionSummary } from './types';
import { useInstitutions } from './use-institutions';

/** The Institution the person is working in: the one chosen last in this tab, else the first of theirs. */
export function useChosenInstitution(societyId: string | null) {
  const query = useInstitutions();
  const list = query.data ?? [];
  const [selected, choose] = useRememberedChoice(
    `institution.${societyId ?? ''}`,
    list,
    (item) => item.id,
    list[0],
  );
  return { query, selected, choose };
}

/** Names the Institution a page is about and, with more than one, lets the person change it. */
export function InstitutionSwitcher({
  list,
  selected,
  onChoose,
}: {
  list: InstitutionSummary[];
  selected: InstitutionSummary;
  onChoose: (id: string) => void;
}) {
  const t = useWords();
  return list.length > 1 ? (
    <Select
      label={t('institutionTitle')}
      value={selected.id}
      onChange={(event) => onChoose(event.target.value)}
      options={list.map((item) => ({ value: item.id, label: item.name }))}
      className="max-w-md"
    />
  ) : (
    <p className="text-body font-semibold break-words">{selected.name}</p>
  );
}

/** What stands in for a page while there is no Institution to show it for: loading, the failure, or none. */
export function NoInstitution({ query }: { query: ReturnType<typeof useInstitutions> }) {
  const t = useWords();
  if (query.isPending) return <CardsSkeleton />;
  if (query.isError) {
    return (
      <ReadFailed
        error={query.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <EmptyState title={t('institutionsEmptyTitle')} description={t('institutionsEmptyMessage')} />;
}

/**
 * The body of a setup page that works on one Institution, under the switcher. The body starts afresh for each, so
 * nothing read or typed for one is shown for another.
 */
export function InstitutionScope({
  societyId,
  children,
}: {
  societyId: string | null;
  children: (institution: InstitutionSummary) => ReactNode;
}) {
  const { query, selected, choose } = useChosenInstitution(societyId);
  if (!selected) return <NoInstitution query={query} />;
  return (
    <div className="flex flex-col gap-4">
      <InstitutionSwitcher list={query.data ?? []} selected={selected} onChoose={choose} />
      <div key={selected.id} className="flex flex-col gap-4">
        {children(selected)}
      </div>
    </div>
  );
}
