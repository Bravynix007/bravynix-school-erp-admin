'use client';

import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { todayIst } from '@/lib/format/date';
import { usePaymentFields } from './payment-fields';
import type { Due, PaymentBody } from './types';

/**
 * PLT-70: put right what was recorded about the payment of a Paid due. The amounts cannot change here: that takes
 * undoing the payment. Mounted only while open.
 */
export function CorrectPaymentDialog({
  due,
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  due: Due;
  write: WriteState;
  onSubmit: (body: PaymentBody) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const server = useServerErrors(write.error);
  const payment = usePaymentFields(
    {
      paidDate: due.paidDate ?? '',
      mode: due.paymentMode === null ? '' : String(due.paymentMode),
      reference: due.paymentReference ?? '',
    },
    // PLT-70: money cannot have arrived after the receipt was issued for it. Every Paid due has one.
    { day: todayIst(new Date(due.receipt!.issuedAt)), name: 'the day on the receipt' },
    (field) => {
      server.edit(field);
      onEdit();
    },
  );

  return (
    <FormDialog
      title={`Correct the payment of ${due.invoiceNo}`}
      description="The receipt shows what you save here. To change the amount, undo the payment instead."
      submitLabel="Save"
      write={write}
      onClose={onClose}
      onSubmit={() => {
        const body = payment.body(due.version);
        if (body) onSubmit(body);
      }}
    >
      {payment.fields(server.of)}
    </FormDialog>
  );
}
