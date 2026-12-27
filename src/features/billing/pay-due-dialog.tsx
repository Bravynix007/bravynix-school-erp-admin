'use client';

import { useRef, useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldGroup } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { formatMoney } from '@/lib/format/money';
import { todayIst } from '@/lib/format/date';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { PROOF_HINT, SETTLED_ERROR_COPY, SHOW_TO_SCHOOL, SHOW_TO_SCHOOL_HINT } from './dues-copy';
import { usePaymentFields } from './payment-fields';
import type { Due, PayDueBody } from './types';

const PAY_WITH_PROOF_COPY: Record<string, string> = {
  ...SETTLED_ERROR_COPY,
  INVALID_STATE:
    'Nothing was saved. This due is already paid or cancelled (reload to see it), or its Society’s data is being deleted, which takes no file: leave the proof out.',
};

/**
 * PLT-29: record that a due was paid, when and how, with a proof of it if there is one, shown to the school or not. The
 * date cannot be after today in India. Mounted only while open.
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
  const [proof, setProof] = useState<File | null>(null);
  const [shown, setShown] = useState(false);
  const server = useServerErrors(write.error);
  const edit = (field: string) => {
    server.edit(field);
    onEdit();
  };
  const payment = usePaymentFields(
    { paidDate: todayIst(), mode: '', reference: '' },
    { day: todayIst(), name: 'today' },
    edit,
  );
  const chooseProof = (file: File | null) => {
    edit('proofFileId');
    setProof(file);
  };
  const fileButton = useRef<HTMLButtonElement>(null);

  return (
    <FormDialog
      title={`Mark ${due.invoiceNo} as paid`}
      description={`${formatMoney(due.totalAmount)} from ${due.societyName}. A wrong payment can be corrected or undone afterwards.`}
      submitLabel="Mark as paid"
      // With a file chosen, a refused state may also be a Society whose data is being deleted, which takes no file.
      write={proof ? { ...write, overrides: PAY_WITH_PROOF_COPY } : write}
      onClose={onClose}
      onSubmit={() => {
        const body = payment.body(due.version);
        if (body) onSubmit(proof && shown ? { ...body, showProofToSchool: true } : body, proof);
      }}
    >
      {payment.fields(server.of)}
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
      {proof ? (
        <Checkbox
          label={SHOW_TO_SCHOOL}
          hint={SHOW_TO_SCHOOL_HINT}
          checked={shown}
          onChange={(event) => {
            onEdit();
            setShown(event.target.checked);
          }}
        />
      ) : null}
    </FormDialog>
  );
}
