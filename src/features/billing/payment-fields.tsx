'use client';

import { useState } from 'react';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { formatSchoolDate } from '@/lib/format/date';
import { isRealDay } from './due-form';
import { PAYMENT_MODE_NAMES, type PaymentBody } from './types';

const REFERENCE_LIMIT = 100;

const MODES = Object.entries(PAYMENT_MODE_NAMES).map(([value, label]) => ({ value, label }));

/** What the operator is told about a refused field: found here, else by the server. */
type ErrorOf = (field: string) => string | undefined;

/** The last day a payment may be dated, and what that day is called in the message. */
export interface LatestDay {
  day: string;
  name: 'today' | 'the day on the receipt';
}

/**
 * When and how a due was paid, as PLT-29 records it and PLT-70 corrects it. `body()` checks what is entered and gives
 * it, or nothing while a field is wrong. `onEdit` is told the field each change is made to.
 */
export function usePaymentFields(
  start: { paidDate: string; mode: string; reference: string },
  latest: LatestDay,
  onEdit: (field: string) => void,
) {
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const change = (field: string, value: Partial<typeof start>) => {
    onEdit(field);
    setValues((current) => ({ ...current, ...value }));
  };

  function body(version: number): PaymentBody | undefined {
    const { paidDate, mode, reference } = values;
    const found: Record<string, string> = {};
    if (paidDate === '') found.paidDate = 'Choose the day it was paid.';
    else if (!isRealDay(paidDate)) found.paidDate = 'Enter a valid date.';
    else if (paidDate > latest.day)
      found.paidDate = `It cannot be after ${latest.name}, ${formatSchoolDate(latest.day)}.`;
    if (mode === '') found.paymentMode = 'Choose how it was paid.';
    const text = reference.trim();
    if (text.length > REFERENCE_LIMIT) found.paymentReference = `Use at most ${REFERENCE_LIMIT} characters.`;
    setErrors(found);
    if (Object.keys(found).length > 0) return undefined;
    return { version, paidDate, paymentMode: Number(mode), ...(text ? { paymentReference: text } : {}) };
  }

  const fields = (serverError: ErrorOf) => (
    <>
      <TextField
        label="Paid on"
        type="date"
        max={latest.day}
        requiredMark
        value={values.paidDate}
        onChange={(event) => change('paidDate', { paidDate: event.target.value })}
        error={errors.paidDate ?? serverError('paidDate')}
      />
      <Select
        label="Paid by"
        requiredMark
        placeholder="Choose"
        options={MODES}
        value={values.mode}
        onChange={(event) => change('paymentMode', { mode: event.target.value })}
        error={errors.paymentMode ?? serverError('paymentMode')}
      />
      <TextField
        label="Reference"
        hint="Optional. A UTR, a cheque number or a receipt number."
        value={values.reference}
        onChange={(event) => change('paymentReference', { reference: event.target.value })}
        error={errors.paymentReference ?? serverError('paymentReference')}
      />
    </>
  );

  return { fields, body };
}
