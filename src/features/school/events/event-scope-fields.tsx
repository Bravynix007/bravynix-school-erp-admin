'use client';

import type { Ref } from 'react';
import { Select } from '@/components/ui/select';
import { useWords } from '@/words/words';
import type { InstitutionSummary } from '../institutions/types';
import { EVENT_SCOPES, SCOPE_WORDS } from './event-text';
import type { EventScope } from './types';

/**
 * Who an event belongs to: the whole Society or one Institution, which is then chosen. Without `onScope` the scope is
 * fixed, as an Admin's events are for an Institution, and only that is chosen.
 */
export function EventScopeFields({
  ref,
  scope,
  onScope,
  institutions,
  institutionId,
  onInstitution,
  error,
}: {
  /** The first of the two, for a dialog that puts the keyboard on it. */
  ref?: Ref<HTMLSelectElement>;
  scope: EventScope;
  onScope?: (scope: EventScope) => void;
  institutions: InstitutionSummary[];
  /** The one shown as chosen, '' while none is. */
  institutionId: string;
  onInstitution: (id: string) => void;
  /** What to say under the Institution, when a refusal names it. */
  error?: string;
}) {
  const t = useWords();
  return (
    <>
      {onScope ? (
        <Select
          ref={ref}
          label={t('eventScope')}
          value={String(scope)}
          options={EVENT_SCOPES.map((one) => ({ value: String(one), label: t(SCOPE_WORDS[one]) }))}
          onChange={(event) => onScope(Number(event.target.value) as EventScope)}
        />
      ) : null}
      {scope === 2 ? (
        <Select
          label={t('eventFieldInstitution')}
          requiredMark
          placeholder={t('staffTeachingChoose')}
          value={institutionId}
          error={error}
          options={institutions.map((one) => ({ value: one.id, label: one.name }))}
          onChange={(event) => onInstitution(event.target.value)}
        />
      ) : null}
    </>
  );
}
