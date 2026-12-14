'use client';

import { useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Textarea } from '@/components/ui/textarea';
import { NOTE_LIMIT } from './ai-report-text';

/**
 * PLT-36: resolving a report is final. It needs a note that says what was done, and it deletes the reported answer and
 * the copy of the chat (PRD decision 23), so the dialog says that before it is saved. Mounted only while open.
 */
export function ResolveDialog({
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  write: WriteState;
  onSubmit: (note: string) => void;
  /** The note was edited: the refusal was about the old text, so its banner goes too. */
  onEdit: () => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const server = useServerErrors(write.error);
  const text = note.trim();

  return (
    <FormDialog
      title="Resolve this report"
      description="What you write here is kept with the report."
      submitLabel="Resolve"
      write={write}
      onClose={onClose}
      onSubmit={() => {
        if (text === '') setError('Write what was done about this report.');
        else if (text.length > NOTE_LIMIT) setError(`Use at most ${NOTE_LIMIT} characters.`);
        else onSubmit(text);
      }}
    >
      <InlineAlert tone="warning">
        Resolving cannot be undone. The reported answer and the copy of the chat are deleted for good.
      </InlineAlert>
      <Textarea
        label="Resolution note"
        autoFocus
        requiredMark
        rows={5}
        maxLength={NOTE_LIMIT + 100}
        value={note}
        onChange={(event) => {
          server.edit('resolutionNote');
          onEdit();
          setError(undefined);
          setNote(event.target.value);
        }}
        error={error ?? server.of('resolutionNote')}
        hint="For example, what was wrong and what was changed. The Owners and Admins of the school do not see the chat."
      />
    </FormDialog>
  );
}
