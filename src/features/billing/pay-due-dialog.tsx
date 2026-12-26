'use client';

import { useRef, useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { formatMoney } from '@/lib/format/money';
import { formatSchoolDate, todayIst } from '@/lib/format/date';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { isRealDay } from './due-form';
import { PROOF_HINT, SETTLED_ERROR_COPY } from './dues-copy';
import { PAYMENT_MODE_NAMES, type Due, type PayDueBody } from './types';

const REFERENCE_LIMIT = 100;

const MODES = Object.entries(PAYMENT_MODE_NAMES).map(([value, label]) => ({ value, label }));

const PAY_WITH_PROOF_COPY: Record<string, string> = {
  ...SETTLED_ERROR_COPY,
  INVALID_STATE:
    'Nothing was saved. This due is already paid or cancelled (reload to see it), or its Society’s data is being deleted, which takes no file: leave the proof out.',
};

/**
 * PLT-29: record that a due was paid, when and how, with a proof of it if there is one. Paid is final, so the dialog
 * says so. The date cannot be after today in India. Mounted only while open.
 */
export function PayDueDialog({
  due,
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  due: Due;
  write: WriteState;
  onSubmit: (body: PayDueBody, proof: File | null) => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const today = todayIst();
  const [paidDate, setPaidDate] = useState(today);
  const [mode, setMode] = useState('');
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = useServerErrors(write.error);
  const edited =
    <T,>(field: string, set: (value: T) => void) =>
    (value: T) => {
      server.edit(field);
      onEdit();
      set(value);
    };
  const chooseProof = edited('proofFileId', setProof);
  const fileButton = useRef<HTMLButtonElement>(null);

  return (
    <FormDialog
      title={`Mark ${due.invoiceNo} as paid`}
      description={`${formatMoney(due.totalAmount)} from ${due.societyName}. A paid due cannot be changed or cancelled afterwards.`}
      submitLabel="Mark as paid"
      // With a file chosen, a refused state may also be a Society whose data is being deleted, which takes no file.
      write={proof ? { ...write, overrides: PAY_WITH_PROOF_COPY } : write}
      onClose={onClose}
      onSubmit={() => {
        const found: Record<string, string> = {};
        if (paidDate === '') found.paidDate = 'Choose the day it was paid.';
        else if (!isRealDay(paidDate)) found.paidDate = 'Enter a valid date.';
        else if (paidDate > today) found.paidDate = `It cannot be after today, ${formatSchoolDate(today)}.`;
        if (mode === '') found.paymentMode = 'Choose how it was paid.';
        if (reference.trim().length > REFERENCE_LIMIT) {
          found.paymentReference = `Use at most ${REFERENCE_LIMIT} characters.`;
        }
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        const text = reference.trim();
        onSubmit(
          {
            version: due.version,
            paidDate,
            paymentMode: Number(mode),
            ...(text ? { paymentReference: text } : {}),
          },
          proof,
        );
      }}
    >
      <TextField
        label="Paid on"
        type="date"
        max={today}
        requiredMark
        value={paidDate}
        onChange={(event) => edited('paidDate', setPaidDate)(event.target.value)}
        error={errors.paidDate ?? server.of('paidDate')}
      />
      <Select
        label="Paid by"
        requiredMark
        placeholder="Choose"
        options={MODES}
        value={mode}
        onChange={(event) => edited('paymentMode', setMode)(event.target.value)}
        error={errors.paymentMode ?? server.of('paymentMode')}
      />
      <TextField
        label="Reference"
        hint="Optional. A UTR, a cheque number or a receipt number."
        value={reference}
        onChange={(event) => edited('paymentReference', setReference)(event.target.value)}
        error={errors.paymentReference ?? server.of('paymentReference')}
      />
      <FieldGroup label="Payment proof" hint={`Optional. ${PROOF_HINT}`} error={server.of('proofFileId')}>
        {(describedBy) => (
          <div className="flex flex-wrap items-center gap-2">
            <FileButton
              ref={fileButton}
              aria-describedby={describedBy}
              accept={DOCUMENT_TYPES}
              inputLabel="Payment proof file"
              variant="secondary"
              size="sm"
              aria-disabled={write.pending || undefined}
              onFile={chooseProof}
            >
              {proof ? 'Change file' : 'Choose file'}
            </FileButton>
            {proof ? (
              <>
                <span className="min-w-0 text-body wrap-anywhere">{proof.name}</span>
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-disabled={write.pending || undefined}
                  onClick={() => {
                    chooseProof(null);
                    // This button goes with the file: focus moves to the one that chooses another.
                    fileButton.current?.focus();
                  }}
                >
                  Leave it out
                </Button>
              </>
            ) : null}
          </div>
        )}
      </FieldGroup>
    </FormDialog>
  );
}
