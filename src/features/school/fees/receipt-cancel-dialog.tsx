'use client';

import { ApiError } from '@/lib/api/api-error';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { ReasonDialog } from '../reason-dialog';
import { FEE_PAYMENT_ERRORS } from './errors';
import type { FeeReceipt } from './types';
import { useCancelReceipt } from './use-fees';

/** The shortest a reason may be (API design 10.21). */
const SHORTEST_REASON = 5;

/** Cancel receipt (FEE-14): asks for the reason, which is kept in the audit log. */
export function ReceiptCancelDialog({
  receipt,
  institutionId,
  onCancelled,
  onAlreadyCancelled,
  onClose,
}: {
  receipt: FeeReceipt;
  institutionId: string;
  onCancelled: () => void;
  /** Someone else cancelled it first: nothing is left to ask. */
  onAlreadyCancelled: () => void;
  onClose: () => void;
}) {
  const t = useWords();
  const cancel = useCancelReceipt(institutionId);
  const attempt = useGuardedWrite();
  return (
    <ReasonDialog
      title={t('feesCancelTitle', { number: receipt.receiptNo })}
      message={t('feesCancelMessage')}
      label={t('feesCancelReasonField')}
      confirmLabel={t('feesReceiptCancel')}
      dismissLabel={t('feesCancelKeep')}
      tooShort={t('feesCancelReasonTooShort')}
      shortest={SHORTEST_REASON}
      words={FEE_PAYMENT_ERRORS}
      pending={cancel.isPending}
      error={cancel.error}
      onConfirm={(reason) =>
        attempt(
          (settled) =>
            cancel.mutate(
              { receiptId: receipt.id, reason },
              {
                onSuccess: settled.onSuccess,
                onError: (error) => {
                  settled.onError();
                  if (error instanceof ApiError && error.code === 'ALREADY_CANCELLED') onAlreadyCancelled();
                },
              },
            ),
          onCancelled,
        )
      }
      onClose={onClose}
    />
  );
}
