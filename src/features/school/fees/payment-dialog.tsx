'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { DateField } from '@/components/ui/date-field';
import { FieldGroup } from '@/components/ui/field';
import { MoneyField } from '@/components/ui/money-field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { isDefiniteRefusal, useIdempotencyKey } from '@/lib/api/idempotency';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { todayIst } from '@/lib/format/date';
import { formatMoney, fromPaise, toPaise } from '@/lib/format/money';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { ErrorWords } from '../errors';
import { FileField, mayPass } from '../file-field';
import { SaveRefused } from '../save-refused';
import { useSchoolForm } from '../use-school-form';
import { FEE_PAYMENT_ERRORS } from './errors';
import { MODE_WORDS } from './fee-receipts';
import { fitsAmount, typedPaise } from './form-values';
import type { FeeAccount, PaymentMode } from './types';
import { useProofUpload, useRecordPayment } from './use-fees';

/** The longest a reference number and a note may be (API design 10.20). */
const LONGEST_REFERENCE = 100;
const LONGEST_NOTE = 500;

/** The modes an admin records a payment in: online is for the gateway that comes later. */
const RECORDABLE: PaymentMode[] = [1, 2, 3, 4];
const CASH: PaymentMode = 1;

const FIELDS = new Set(['amount', 'paidDate', 'referenceNo', 'proofFileId']);

function fieldWords(field: string): ErrorWords {
  const words: Record<string, ErrorWords> = {
    amount: {
      AMOUNT_EXCEEDS_BALANCE: 'feesProblemExceedsBalance',
      OUT_OF_RANGE: 'feesProblemAmount',
      INVALID_FORMAT: 'feesProblemAmount',
    },
    referenceNo: { REQUIRED: 'feesProblemReference' },
    proofFileId: { INVALID_VALUE: 'errorFeeProofInvalid' },
  };
  return words[field] ?? {};
}

/** Record payment (FEE-12, PRD 8.4): amount, date, mode, reference, note and an optional proof. */
export function PaymentDialog({
  account,
  institutionId,
  onRecorded,
  onClose,
}: {
  /** The account the payment was begun on, as last read. */
  account: FeeAccount;
  institutionId: string;
  onRecorded: (receiptNo: string) => void;
  onClose: () => void;
}) {
  const t = useWords();
  const pay = useRecordPayment(institutionId);
  const upload = useProofUpload(institutionId);
  const keyForSend = useIdempotencyKey(pay.error);
  const attempt = useGuardedWrite();
  const [today] = useState(todayIst);
  const [amount, setAmount] = useState('');
  const [paidDate, setPaidDate] = useState(today);
  const [mode, setMode] = useState(CASH);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(pay.error, fieldWords);
  const balance = account.summary.balanceAmount;
  const needsReference = mode !== CASH;
  // A proof on its way, or one that failed and can be sent again, is not left behind without a word.
  const proofPending = upload.isPending || mayPass(upload.error);

  // A payment whose answer was lost may be off the balance already. Then only the server can tell: it has the key.
  const mayHaveLanded = pay.error !== null && !isDefiniteRefusal(pay.error);

  function problems() {
    const paise = typedPaise(amount);
    const exceeds = !mayHaveLanded && paise !== undefined && paise > (toPaise(balance) ?? 0n);
    return formProblems({
      amount:
        (paise === undefined || paise <= 0n ? t('feesProblemAmount') : false) ||
        (exceeds && t('feesProblemExceedsBalance')),
      paidDate:
        halfTypedDates(body.current, t('webDateIncomplete')).paidDate ||
        (paidDate === '' && t('errorFieldRequired')) ||
        (paidDate > today && t('feesProblemFutureDate')),
      referenceNo: needsReference && reference.trim() === '' && t('feesProblemReference'),
    });
  }

  function submit() {
    if (!form.accept(problems())) return;
    const payment = {
      amount: fromPaise(typedPaise(amount)!),
      paidDate,
      paymentMode: mode,
      referenceNo: reference.trim() || undefined,
      note: note.trim() || undefined,
      proofFileId: upload.data,
    };
    attempt<{ receipt: { receiptNo: string } }>(
      (settled) => pay.mutate({ accountId: account.id, body: payment, key: keyForSend() }, settled),
      ({ receipt }) => onRecorded(receipt.receiptNo),
    );
  }

  return (
    <FormDialog
      title={t('feesRecordPayment')}
      description={t('feesPaymentHint', { amount: formatMoney(balance) })}
      submitLabel={t('feesPaymentSave')}
      dismissLabel={t('cancel')}
      submitDisabled={proofPending}
      write={{ pending: pay.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <MoneyField
          label={t('feesPaymentAmountField')}
          requiredMark
          value={amount}
          error={form.errorOf('amount')}
          onValueChange={(value) => {
            if (!fitsAmount(value)) return;
            setAmount(value);
            form.edit('amount');
          }}
        />
        <DateField
          label={t('feesPaymentDateField')}
          name="paidDate"
          requiredMark
          max={today}
          value={paidDate}
          error={form.errorOf('paidDate')}
          onChange={(event) => {
            setPaidDate(event.target.value);
            form.edit('paidDate');
          }}
        />
        <Select
          label={t('feesPaymentModeField')}
          value={String(mode)}
          options={RECORDABLE.map((one) => ({
            value: String(one),
            label: t(MODE_WORDS[one] as 'errorGeneric'),
          }))}
          onChange={(event) => {
            setMode(Number(event.target.value) as PaymentMode);
            form.edit('referenceNo');
          }}
        />
        <TextField
          label={t('feesPaymentReferenceField')}
          requiredMark={needsReference}
          maxLength={LONGEST_REFERENCE}
          value={reference}
          error={form.errorOf('referenceNo')}
          onChange={(event) => {
            setReference(event.target.value);
            form.edit('referenceNo');
          }}
        />
        <Textarea
          label={t('feesPaymentNoteField')}
          rows={3}
          maxLength={LONGEST_NOTE}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldGroup label={t('feesPaymentProofTitle')}>
          {() => (
            <FileField
              upload={upload}
              accept={DOCUMENT_TYPES}
              chooseLabel={t('filesChooseDocument')}
              hint={t('filesDocumentHint')}
              disabled={pay.isPending}
              error={form.errorOf('proofFileId')}
              onFile={(file) => {
                form.edit('proofFileId');
                if (file) upload.mutate(file);
                else upload.reset();
              }}
            />
          )}
        </FieldGroup>
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={FEE_PAYMENT_ERRORS} />
    </FormDialog>
  );
}
