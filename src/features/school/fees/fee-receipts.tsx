'use client';

import { useId, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { StatusChip } from '@/components/ui/status-chip';
import { formatSchoolDate } from '@/lib/format/date';
import { formatMoney } from '@/lib/format/money';
import { useWords, type WordKey } from '@/words/words';
import { DetailCard } from '../details';
import type { FeeReceipt, PaymentMode } from './types';

export const MODE_WORDS: Record<PaymentMode, WordKey> = {
  1: 'feesModeCash',
  2: 'feesModeBankTransfer',
  3: 'feesModeUpi',
  4: 'feesModeCheque',
  5: 'feesModeOnline',
};

/** The payments of an account, each with its numbered receipt; a cancelled one stays, marked. */
export function Receipts({
  receipts,
  opening,
  failure,
  onDownload,
  onCancel,
}: {
  receipts: FeeReceipt[];
  /** The receipt whose link is being asked for. */
  opening: string | undefined;
  /** Why the last link could not be. */
  failure: ReactNode;
  onDownload: (receipt: FeeReceipt) => void;
  /** Absent for someone who cancels none. */
  onCancel?: (receipt: FeeReceipt) => void;
}) {
  const t = useWords();
  const ids = useId();
  return (
    <DetailCard title={t('feesReceiptsTitle')}>
      <div className="flex flex-col gap-3">
        {failure}
        {receipts.length === 0 ? (
          <p className="text-body text-ink-secondary">{t('feesReceiptsEmpty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line-subtle">
            {receipts.map((receipt) => (
              <li key={receipt.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <h3 id={`${ids}${receipt.id}`} className="min-w-0 text-body font-semibold wrap-anywhere">
                    {receipt.receiptNo}
                  </h3>
                  {receipt.receiptStatus === 0 ? (
                    <StatusChip tone="error" label={t('feesReceiptCancelled')} />
                  ) : null}
                </div>
                <p className="flex flex-wrap justify-between gap-x-4 text-body">
                  <span>
                    {t('feesReceiptMeta', {
                      mode: t(MODE_WORDS[receipt.paymentMode] as 'errorGeneric'),
                      date: formatSchoolDate(receipt.paidDate),
                    })}
                  </span>
                  <span className="ml-auto tabular">{formatMoney(receipt.amount)}</span>
                </p>
                <div className="text-caption wrap-anywhere text-ink-secondary">
                  {receipt.referenceNo ? (
                    <p>{t('feesReceiptReference', { number: receipt.referenceNo })}</p>
                  ) : null}
                  {receipt.note ? <p>{t('feesReceiptNote', { note: receipt.note })}</p> : null}
                  {receipt.cancelReason ? (
                    <p>{t('feesReceiptCancelReason', { reason: receipt.cancelReason })}</p>
                  ) : null}
                  {receipt.isPdfReady ? null : <p>{t('feesReceiptPreparing')}</p>}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  {onCancel && receipt.receiptStatus !== 0 ? (
                    <Button
                      variant="tertiary"
                      size="sm"
                      // The button's own words and then the number: in some languages a sentence would split them.
                      id={`${ids}${receipt.id}-cancel`}
                      aria-labelledby={`${ids}${receipt.id}-cancel ${ids}${receipt.id}`}
                      onClick={() => onCancel(receipt)}
                    >
                      {t('feesReceiptCancel')}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t('feesReceiptDownloadLabel', { number: receipt.receiptNo })}
                    // One link is asked for at a time, and none while the PDF is still being made.
                    aria-disabled={!receipt.isPdfReady || opening !== undefined || undefined}
                    loading={opening === receipt.id}
                    onClick={() => onDownload(receipt)}
                  >
                    {t('fileDownload')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DetailCard>
  );
}
