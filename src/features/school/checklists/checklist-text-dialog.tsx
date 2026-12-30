'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolForm } from '../use-school-form';
import { checklistFieldWords, CHECKLIST_ERRORS } from './errors';
import type { Checklist } from './types';
import { useChangeChecklist } from './use-checklists';

/** Asks for one line of a checklist, its new name or a new point, and sends it (CHK-04, CHK-06). */
export function ChecklistTextDialog({
  checklistId,
  field,
  title,
  message,
  label,
  missing,
  submitLabel,
  maxLength,
  send,
  onClose,
}: {
  checklistId: string;
  /** What the API calls the line. */
  field: 'title' | 'text';
  title: string;
  message: string;
  label: string;
  /** Said when nothing was typed. */
  missing: string;
  submitLabel: string;
  maxLength: number;
  send: (text: string) => Promise<Checklist>;
  onClose: () => void;
}) {
  const t = useWords();
  const change = useChangeChecklist(checklistId);
  const attempt = useGuardedWrite();
  const [text, setText] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(change.error, checklistFieldWords);

  const submit = () => {
    const typed = text.trim();
    if (!form.accept(formProblems({ [field]: !typed && missing }))) return;
    attempt((settled) => change.mutate(() => send(typed), settled), onClose);
  };

  return (
    <FormDialog
      title={title}
      description={message}
      submitLabel={submitLabel}
      dismissLabel={t('cancel')}
      write={{ pending: change.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body}>
        <TextField
          label={label}
          maxLength={maxLength}
          value={text}
          error={form.errorOf(field)}
          onChange={(event) => {
            setText(event.target.value);
            form.edit(field);
          }}
        />
      </div>
      <SaveRefused error={form.error} fields={new Set([field])} words={CHECKLIST_ERRORS} />
    </FormDialog>
  );
}
