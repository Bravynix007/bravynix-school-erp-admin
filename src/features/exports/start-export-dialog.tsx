'use client';

import { useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Textarea } from '@/components/ui/textarea';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { REASON_LENGTH, emptyExportForm, exportBody, exportFormErrors, type ExportForm } from './export-form';
import type { StartExportBody } from './types';

/**
 * PLT-38: confirms a full export of one Institution (plan decision 2). An ordinary export leaves out Aadhaar numbers
 * and reported chats; a legal request puts them in and needs a reason, which is audited (SDD 13.4). One
 * Idempotency-Key belongs to one form, so a lost answer cannot start a second export. Mounted only while open.
 */
export function StartExportDialog({
  institutionName,
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  institutionName: string;
  write: WriteState;
  onSubmit: (body: StartExportBody, idempotencyKey: string) => void;
  /** A field was edited: the refusal was about the old details, so its banner goes too. */
  onEdit: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ExportForm>(emptyExportForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = useServerErrors(write.error);
  const keyForSend = useIdempotencyKey(write.error);
  const change = (next: Partial<ExportForm>) => {
    server.edit('reason');
    onEdit();
    setErrors({});
    setForm((current) => ({ ...current, ...next }));
  };

  return (
    <FormDialog
      title={`Export all data of ${institutionName}?`}
      description="Every table of this Institution is written as a CSV file in one ZIP. Photos and documents are listed by name; the files themselves are not included."
      submitLabel="Start export"
      write={write}
      onClose={onClose}
      onSubmit={() => {
        const found = exportFormErrors(form);
        setErrors(found);
        if (Object.keys(found).length === 0) onSubmit(exportBody(form), keyForSend());
      }}
    >
      <InlineAlert tone="info">
        The file is kept for 7 days. Each download is recorded in the audit log.
      </InlineAlert>
      <Checkbox
        label="Legal request: include Aadhaar numbers and reported chats"
        hint="Only for a court order or another legal duty. The reason is recorded in the audit log."
        checked={form.legal}
        onChange={(event) => change({ legal: event.target.checked })}
      />
      {form.legal ? (
        <Textarea
          label="Reason for the legal request"
          requiredMark
          autoFocus
          maxLength={REASON_LENGTH.max}
          hint={`${REASON_LENGTH.min} to ${REASON_LENGTH.max} characters. For example, the court order it answers.`}
          value={form.reason}
          onChange={(event) => change({ reason: event.target.value })}
          error={errors.reason ?? server.of('reason')}
        />
      ) : null}
    </FormDialog>
  );
}
