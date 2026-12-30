'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { useId, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/field';
import { FileButton } from '@/components/ui/file-button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api/api-error';
import { formatFileSize } from '@/lib/format/count';
import { useWords } from '@/words/words';
import { UPLOAD_ERRORS } from './errors';
import { WriteFailed } from './write-failed';

/** A file that could not be sent is worth sending again: the connection or the store may do better. */
export function mayPass(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.isRetryable || error.status >= 500 || ['UPLOAD_NOT_FOUND', 'UPLOAD_FAILED'].includes(error.code))
  );
}

/** A file for a form: chosen, sent at once, and taken away again. */
export function FileField({
  upload,
  accept,
  chooseLabel,
  hint,
  disabled,
  error,
  onFile,
}: {
  /** Sends the file chosen. */
  upload: UseMutationResult<unknown, unknown, File>;
  /** The types the file dialog offers. */
  accept: readonly string[];
  chooseLabel: string;
  /** What may be chosen, said while nothing is. */
  hint: string;
  disabled: boolean;
  /** What the form finds wrong with the file, said under it and tied to its button. */
  error?: string;
  /** A file to send, or `null` to take the one there is away. */
  onFile: (file: File | null) => void;
}) {
  const t = useWords();
  // The button that stays: the other two go away with their own press, and leave it the keyboard.
  const chooser = useRef<HTMLButtonElement>(null);
  const id = useId();
  const press = (file: File | null) => {
    onFile(file);
    chooser.current?.focus();
  };
  const again = mayPass(upload.error) ? upload.variables : undefined;
  // A file that will be refused again is not kept on the screen: the message says why.
  const file = upload.isPending || upload.data || again ? upload.variables : undefined;
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-body wrap-anywhere text-ink-secondary">
        {file ? t('filesNameAndSize', { name: file.name, size: formatFileSize(file.size) }) : hint}
      </p>
      <div className="flex flex-wrap gap-2">
        <FileButton
          ref={chooser}
          variant="secondary"
          accept={accept}
          inputLabel={chooseLabel}
          aria-disabled={upload.isPending || disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onFile={onFile}
        >
          {file ? t('filesChangeDocument') : chooseLabel}
        </FileButton>
        {file && !upload.isPending ? (
          <Button variant="tertiary" disabled={disabled} onClick={() => press(null)}>
            {t('filesRemoveDocument')}
          </Button>
        ) : null}
      </div>
      <FieldMessage controlId={id} error={error} />
      <p role="status" className="flex items-center gap-2 text-caption text-ink-secondary empty:hidden">
        {upload.isPending ? (
          <>
            <Spinner size={14} />
            {t('filesUploadingDocument')}
          </>
        ) : null}
      </p>
      {upload.error ? (
        <WriteFailed
          error={upload.error}
          words={UPLOAD_ERRORS}
          action={
            again ? (
              <Button variant="secondary" size="sm" onClick={() => press(again)}>
                {t('retry')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
    </div>
  );
}
