'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { SaveRefused } from './save-refused';
import { useSchoolForm } from './use-school-form';

/** The most a reason may be. */
const LONGEST = 500;

/** Asks why something is done before it is, such as voiding a register or cancelling a marks sheet. */
export function ReasonDialog({
  title,
  message,
  label,
  confirmLabel,
  dismissLabel,
  tooShort,
  shortest = 1,
  tone = 'danger',
  words,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  /** Names the box the reason is typed in. */
  label: string;
  confirmLabel: string;
  /** In place of "Cancel", where that word means something else. */
  dismissLabel?: string;
  /** Said under a reason with fewer than `shortest` characters. */
  tooShort: string;
  shortest?: number;
  tone?: 'primary' | 'danger';
  words: ErrorWords;
  pending: boolean;
  error: unknown;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const t = useWords();
  const [reason, setReason] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(error, words);
  return (
    <FormDialog
      title={title}
      description={message}
      submitLabel={confirmLabel}
      dismissLabel={dismissLabel ?? t('cancel')}
      tone={tone}
      write={{ pending, error: null }}
      onClose={onClose}
      onSubmit={() => {
        const short = reason.trim().length < shortest;
        if (!form.accept(formProblems({ reason: short && tooShort }))) return;
        onConfirm(reason.trim());
      }}
    >
      <div ref={body}>
        <Textarea
          label={label}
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
      <SaveRefused error={form.error} fields={new Set(['reason'])} words={words} />
    </FormDialog>
  );
}
