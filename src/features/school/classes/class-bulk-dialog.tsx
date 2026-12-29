'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorBanner } from '@/components/ui/error-banner';
import { ApiError } from '@/lib/api/api-error';
import { focusOnArrival } from '@/lib/dom/focus-on-arrival';
import { reveal } from '@/lib/dom/reveal';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { useSchoolToast } from '../toast';
import { bulkErrorMessage } from './errors';
import { allowsStream, type ClassChoice } from './types';
import { useAddClasses, useClassChoices } from './use-classes';

/**
 * Adds several classes at once (CLS-03). A Pre-University class needs its stream named, so it is added one at a time.
 */
export function ClassBulkDialog({
  institutionId,
  added,
  onClose,
}: {
  institutionId: string;
  /** The predefined classes the Institution has already: those cannot be added twice. */
  added: ReadonlySet<string>;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const choices = useClassChoices(institutionId);
  const add = useAddClasses(institutionId);
  const attempt = useGuardedWrite();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // The names sent, in order, so that a refusal naming `classes[1]` can name the class.
  const [sent, setSent] = useState<string[]>([]);

  const offered = (choices.data ?? []).filter((choice) => !allowsStream(choice));
  // One added meanwhile is not sent, though it was ticked.
  const chosen = offered.filter((choice) => ticked.has(choice.id) && !added.has(choice.id));
  // Where the keyboard starts, also when the choices arrive after the dialog opened. Held from then on: a box that is
  // added meanwhile must not send the keyboard to the next one.
  const [first, setFirst] = useState<string>();
  if (first === undefined && choices.data) {
    const listed = categoriesOf(offered).flatMap(({ members }) => members);
    setFirst(listed.find((choice) => !added.has(choice.id))?.id ?? '');
  }

  const tick = (id: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(id);
    else next.delete(id);
    setTicked(next);
  };

  return (
    <FormDialog
      title={t('classBulkTitle')}
      submitLabel={t('classBulkAdd', { count: chosen.length })}
      submitDisabled={chosen.length === 0}
      dismissLabel={t('cancel')}
      write={{ pending: add.isPending, error: null }}
      onClose={onClose}
      onSubmit={() => {
        setSent(chosen.map((choice) => choice.name));
        attempt(
          (settled) =>
            add.mutate(
              chosen.map((choice) => choice.id),
              settled,
            ),
          () => {
            onClose();
            toast(t('classesAdded', { count: chosen.length }));
          },
        );
      }}
    >
      <p className="text-body">{t('classBulkMessage')}</p>
      {choices.isPending ? (
        <CardsSkeleton />
      ) : !choices.data ? (
        <ReadFailed
          error={choices.error}
          notFound={t('errorInstitutionNotFound')}
          onRetry={() => void choices.refetch()}
        />
      ) : (
        <>
          {offered.every((choice) => added.has(choice.id)) ? (
            <p className="text-body font-medium">{t('classBulkNone')}</p>
          ) : null}
          {categoriesOf(offered).map(({ category, members }) => (
            <fieldset key={category.id} className="min-w-0">
              <legend className="text-label font-medium wrap-anywhere text-ink-secondary">
                {category.name}
              </legend>
              {members.map((choice) => (
                <Checkbox
                  key={choice.id}
                  ref={choice.id === first ? focusOnArrival : undefined}
                  label={<span className="wrap-anywhere">{choice.name}</span>}
                  hint={added.has(choice.id) ? t('classBulkAlready') : undefined}
                  disabled={added.has(choice.id)}
                  checked={ticked.has(choice.id) && !added.has(choice.id)}
                  onChange={(event) => tick(choice.id, event.target.checked)}
                />
              ))}
            </fieldset>
          ))}
        </>
      )}
      {add.error ? (
        <div ref={reveal}>
          <ErrorBanner
            message={bulkErrorMessage(t, add.error, sent)}
            code={add.error instanceof ApiError ? add.error.code : undefined}
          />
        </div>
      ) : null}
    </FormDialog>
  );
}

/** The choices under their categories, in the order they come. */
function categoriesOf(choices: ClassChoice[]) {
  const byId = new Map<string, { category: ClassChoice['category']; members: ClassChoice[] }>();
  for (const choice of choices) {
    const held = byId.get(choice.category.id) ?? { category: choice.category, members: [] };
    held.members.push(choice);
    byId.set(choice.category.id, held);
  }
  return [...byId.values()];
}
