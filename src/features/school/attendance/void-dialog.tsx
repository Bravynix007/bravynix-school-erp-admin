'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolForm } from '../use-school-form';
import { ACTION_ERRORS } from './marks';

/** The reason ATT-06 takes. */
const SHORTEST = 5;
const LONGEST = 500;

/** Asks why a register is voided before it is (API design 10.12a). */
export function VoidDialog({
  pending,
  error,
  onVoid,
  onClose,
}: {
  pending: boolean;
  error: unknown;
  onVoid: (reason: string) => void;
  onClose: () => void;
}) {
  const t = useWords();
  const [reason, setReason] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(error, ACTION_ERRORS);
  return (
    <FormDialog
      title={t('attendanceVoidTitle')}
      description={t('attendanceVoidMessage')}
      submitLabel={t('attendanceVoidConfirm')}
      dismissLabel={t('cancel')}
      tone="danger"
      write={{ pending, error: null }}
      onClose={onClose}
      onSubmit={() => {
        const short = reason.trim().length < SHORTEST;
        if (!form.accept(formProblems({ reason: short && t('attendanceVoidReasonShort') }))) return;
        onVoid(reason.trim());
      }}
    >
      <div ref={body}>
        <Textarea
          label={t('attendanceVoidReason')}
          rows={3}
          maxLength={LONGEST}
          value={reason}
          error={form.errorOf('reason')}
          onChange={(event) => {
            setReason(event.target.value);
            form.edit('reason');
          }}
        />
      </div>
      <SaveRefused error={form.error} fields={new Set(['reason'])} words={ACTION_ERRORS} />
    </FormDialog>
  );
}
