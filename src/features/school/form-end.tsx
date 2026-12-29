'use client';

import type { Route } from 'next';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { WriteFailed } from './write-failed';

/**
 * What ends a person's form: a refusal that is not all said under its fields, with a way to read the record again when
 * someone else saved first, and the buttons.
 */
export function FormEnd({
  error,
  shown,
  words,
  onReload,
  cancelHref,
  saving,
  notReady,
}: {
  error: unknown;
  /** The fields the form shows an error under. */
  shown: ReadonlySet<string>;
  words: ErrorWords;
  onReload?: () => void;
  cancelHref: Route;
  saving: boolean;
  /** Something the save needs is still on its way. */
  notReady: boolean;
}) {
  const t = useWords();
  return (
    <>
      {error && !onlyFields(error, shown) ? (
        <WriteFailed
          error={error}
          words={words}
          action={
            onReload && error instanceof ApiError && error.code === 'VERSION_CONFLICT' ? (
              <Button variant="secondary" size="sm" onClick={onReload}>
                {t('institutionReload')}
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <LinkButton href={cancelHref} variant="secondary">
          {t('cancel')}
        </LinkButton>
        <Button type="submit" loading={saving} aria-disabled={notReady || undefined}>
          {t('formSave')}
        </Button>
      </div>
    </>
  );
}
