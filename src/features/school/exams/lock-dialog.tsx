'use client';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useWords } from '@/words/words';
import { WriteFailed } from '../write-failed';
import { MARKS_ERRORS } from './marks';

/** Asks before a sheet is verified and locked, which makes its marks final. */
export function LockDialog({
  pending,
  error,
  onConfirm,
  onClose,
}: {
  pending: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useWords();
  return (
    <ConfirmDialog
      open
      title={t('marksLockTitle')}
      consequence={t('marksLockMessage')}
      confirmLabel={t('marksLock')}
      cancelLabel={t('cancel')}
      loading={pending}
      onConfirm={onConfirm}
      onCancel={onClose}
    >
      {error ? <WriteFailed error={error} words={MARKS_ERRORS} /> : null}
    </ConfirmDialog>
  );
}
