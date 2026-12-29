'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import { ApiError } from '@/lib/api/api-error';
import { AddressCleared, clearQuery } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { useRememberedChoice } from '../remembered-choice';
import type { InstitutionSummary } from './types';
import { INSTITUTIONS_KEY, useInstitutions } from './use-institutions';

/**
 * The Institution the person is working in: the one chosen last in this tab, else the first of theirs. `asked` is the
 * one a link to the page names.
 */
export function useChosenInstitution(societyId: string | null, asked: string | null = null) {
  const query = useInstitutions();
  const list = query.data ?? [];
  const [selected, choose] = useRememberedChoice(
    `institution.${societyId ?? ''}`,
    list,
    (item) => item.id,
    list[0],
    asked,
  );
  const chooseAnother = (id: string) => {
    // What the address says of the list on screen is of this Institution's.
    clearQuery();
    choose(id);
  };
  return { query, selected, choose: chooseAnother };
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
 * Stands in for the page after the Institution on screen left the list while the person was working in it. Nothing
 * takes its place by itself: its buttons would be where the other one's were.
 */
function InstitutionLost({ list, onChoose }: { list: InstitutionSummary[]; onChoose: (id: string) => void }) {
  const t = useWords();
  const box = useRef<HTMLDivElement>(null);
  // The control that had focus went with the page.
  useEffect(() => box.current?.focus(), []);
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      <InlineAlert tone="error">{t('errorInstitutionNotFound')}</InlineAlert>
      {list.length > 0 ? (
        <Select
          label={t('institutionTitle')}
          placeholder={t('institutionSwitchTitle')}
          value=""
          onChange={(event) => onChoose(event.target.value)}
          options={list.map((item) => ({ value: item.id, label: item.name }))}
          className="max-w-md"
        />
      ) : null}
    </div>
  );
}

/**
 * The body of a setup page that works on one Institution, under the switcher. The body starts afresh for each, so
 * nothing read or typed for one is shown for another.
 */
export function InstitutionScope({
  societyId,
  asked,
  children,
}: {
  societyId: string | null;
  /** The Institution a link to the page names. */
  asked?: string | null;
  children: (institution: InstitutionSummary) => ReactNode;
}) {
  const { query, selected, choose } = useChosenInstitution(societyId, asked);
  const [onScreen, setOnScreen] = useState<string>();
  // Once another is chosen, what the address said before belongs to the one left behind.
  const [chosenAnother, setChosenAnother] = useState(false);
  const chooseAnother = (id: string) => {
    setChosenAnother(true);
    choose(id);
  };
  const lost =
    onScreen !== undefined && query.data !== undefined && !query.data.some((item) => item.id === onScreen);
  if (!lost && selected && selected.id !== onScreen) setOnScreen(selected.id);

  if (lost) {
    return (
      <InstitutionLost
        list={query.data ?? []}
        onChoose={(id) => {
          chooseAnother(id);
          setOnScreen(id);
        }}
      />
    );
  }
  if (!selected) return <NoInstitution query={query} />;
  return (
    <div className="flex flex-col gap-4">
      <InstitutionSwitcher list={query.data ?? []} selected={selected} onChoose={chooseAnother} />
      <div key={selected.id} className="flex flex-col gap-4">
        <AddressCleared value={chosenAnother}>{children(selected)}</AddressCleared>
      </div>
    </div>
  );
}

/**
 * Whether a list of the chosen Institution was refused because the person no longer reaches it (404): it was
 * deactivated, or their access taken away. The Institutions are then read again, so that the switcher drops it.
 */
export function useInstitutionGone(error: unknown): boolean {
  const queryClient = useQueryClient();
  const gone = error instanceof ApiError && error.code === 'NOT_FOUND';
  useEffect(() => {
    if (gone) void queryClient.invalidateQueries({ queryKey: INSTITUTIONS_KEY, exact: true });
  }, [gone, error, queryClient]);
  return gone;
}
