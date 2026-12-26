'use client';

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { formatInstant } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { DueFileActions } from './due-file-actions';
import { DueFileError } from './due-file-error';
import { RECEIPT_ERROR_COPY } from './dues-copy';
import type { Due, DueReceipt } from './types';
import { useIssueReceipt, useWithdrawReceipt } from './use-dues';

/**
 * PLT-68, PLT-69 and PLT-72: the receipt of a Paid due, which the Society's Owners download. It is drawn from the due,
 * so correcting the payment corrects it; here it is looked at, taken back and issued again.
 */
export function DueReceiptSection({
  due,
  receipt,
  onReload,
}: {
  due: Due;
  receipt: DueReceipt;
  /** Reads the due again. */
  onReload: () => void;
}) {
  const toast = useToast();
  const withdraw = useWithdrawReceipt(due.id);
  const issue = useIssueReceipt(due.id);
  const attempt = useGuardedWrite();
  const [asking, setAsking] = useState(false);
  const takenBack = receipt.withdrawnAt !== null;

  function closeAsking() {
    withdraw.reset();
    setAsking(false);
  }
  function reload() {
    issue.reset();
    closeAsking();
    onReload();
  }
  /** The button that was pressed goes with the change, so focus goes to the section's heading. */
  function changed(message: string) {
    flushSync(() => setAsking(false));
    document.getElementById('due-receipt-heading')?.focus();
    toast.success(message);
  }

  return (
    <section aria-labelledby="due-receipt-heading" className="flex flex-col gap-3">
      <div>
        <h3 id="due-receipt-heading" tabIndex={-1} className="text-h3 font-semibold">
          Receipt
        </h3>
        <p className="text-caption text-ink-secondary">
          {takenBack
            ? `Taken back ${formatInstant(receipt.withdrawnAt!)}. The Society’s Owners are not offered it.`
            : `Issued on ${formatInstant(receipt.issuedAt)}. The Society’s Owners can download it.`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {takenBack ? (
          <Button
            size="sm"
            variant="secondary"
            loading={issue.isPending}
            onClick={() =>
              attempt(
                (settled) => issue.mutate(undefined, settled),
                () => changed('Receipt issued again'),
              )
            }
          >
            Issue again
          </Button>
        ) : (
          <>
            <DueFileActions
              file="receipt"
              dueId={due.id}
              name={`Receipt for ${due.invoiceNo}`}
              noun="receipt"
              errorCopy={RECEIPT_ERROR_COPY}
              onReload={onReload}
            />
            <Button
              size="sm"
              variant="tertiary"
              onClick={() => {
                issue.reset();
                setAsking(true);
              }}
            >
              Take back
            </Button>
          </>
        )}
      </div>
      {issue.isError ? (
        <DueFileError error={issue.error} errorCopy={RECEIPT_ERROR_COPY} onReload={reload} />
      ) : null}
      <ConfirmDialog
        open={asking}
        title="Take back the receipt?"
        consequence="The Society’s Owners can no longer download it. The due stays paid, and you can issue the receipt again."
        confirmLabel="Take back receipt"
        tone="danger"
        loading={withdraw.isPending}
        onCancel={closeAsking}
        onConfirm={() =>
          attempt(
            (settled) => withdraw.mutate(undefined, settled),
            () => changed('Receipt taken back'),
          )
        }
      >
        {withdraw.isError ? (
          <DueFileError error={withdraw.error} errorCopy={RECEIPT_ERROR_COPY} onReload={reload} />
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
