'use client';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { WriteFailed } from './write-failed';

/** Asks before a record is taken out of use, saying what that does, and says why when it is refused. */
export function DeactivateDialog({
  open = true,
  title,
  consequence,
  confirmLabel,
  pending,
  error,
  words,
  onConfirm,
  onCancel,
}: {
  open?: boolean;
  title: string;
  consequence: string;
  confirmLabel: string;
  pending: boolean;
  error: unknown;
  words: ErrorWords;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useWords();
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={title}
      consequence={consequence}
      confirmLabel={confirmLabel}
      cancelLabel={t('cancel')}
      loading={pending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {error ? <WriteFailed error={error} words={words} /> : null}
    </ConfirmDialog>
  );
}
