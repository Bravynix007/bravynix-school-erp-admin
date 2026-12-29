'use client';

import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { FileButton } from '@/components/ui/file-button';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { formatFileSize } from '@/lib/format/count';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { UPLOAD_ERRORS } from '../errors';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { IMPORT_ERRORS } from './errors';
import type { ImportKind } from './types';
import { useSample, type useImportFile } from './use-import';

/** The sample to fill, what goes in each column, and the filled file with the year it is for. */
export function ImportForm({
  kind,
  upload,
  years,
  yearId,
  onYear,
  onFile,
  checking,
  refused,
  onCheck,
}: {
  kind: ImportKind;
  upload: ReturnType<typeof useImportFile>;
  years: { id: string; name: string }[];
  /** `''` while none is chosen. */
  yearId: string;
  onYear: (id: string) => void;
  /** A file to send, or `null` to take the one there is away. */
  onFile: (file: File | null) => void;
  /** The check is on its way. */
  checking: boolean;
  /** Why the last check was refused. */
  refused: unknown;
  onCheck: () => void;
}) {
  const t = useWords();
  return (
    <>
      <Sample kind={kind} />
      <ColumnGuide kind={kind} />
      <DetailCard title={t('importFileStep')}>
        <div className="flex flex-col gap-4">
          <FilledFile upload={upload} disabled={checking} onFile={onFile} />
          <Select
            label={t('importYear')}
            requiredMark
            placeholder={t('choiceNone')}
            value={yearId}
            disabled={checking}
            onChange={(event) => onYear(event.target.value)}
            options={years.map((year) => ({ value: year.id, label: year.name }))}
          />
        </div>
      </DetailCard>
      <div className="flex flex-col items-start gap-3">
        {refused ? <WriteFailed error={refused} words={IMPORT_ERRORS} /> : null}
        <Button loading={checking} disabled={!upload.data || yearId === ''} onClick={onCheck}>
          {t('importCheck')}
        </Button>
        <p className="text-caption text-ink-secondary">{t('importNothingSaved')}</p>
      </div>
    </>
  );
}

function Sample({ kind }: { kind: ImportKind }) {
  const t = useWords();
  const toast = useSchoolToast();
  const sample = useSample(kind.template);
  return (
    <DetailCard title={t('importSampleStep')}>
      <div className="flex flex-col items-start gap-3">
        <p className="text-body text-ink-secondary">{t('importSampleHint')}</p>
        <Button
          variant="secondary"
          loading={sample.isPending}
          onClick={() => sample.mutate(undefined, { onSuccess: () => toast(t('importSampleSaved')) })}
        >
          {t('importDownloadSample')}
        </Button>
        {sample.error ? <WriteFailed error={sample.error} words={IMPORT_ERRORS} /> : null}
      </div>
    </DetailCard>
  );
}

/** What goes in each column of the file. */
function ColumnGuide({ kind }: { kind: ImportKind }) {
  const t = useWords();
  return (
    <DetailCard title={t('importGuideTitle')}>
      <ul className="flex flex-col divide-y divide-line-subtle">
        {kind.columns.map((column) => (
          <li key={column.name} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              {/* The name is what the first row of the file says, so it is never translated. */}
              <span lang="en" className="text-label font-semibold wrap-anywhere">
                {column.name}
              </span>
              <StatusChip
                tone={column.required ? 'info' : 'neutral'}
                label={t(column.required ? 'importRequired' : 'importOptional')}
              />
            </div>
            <p className="text-caption text-ink-secondary">{t(column.help as 'importColSection')}</p>
          </li>
        ))}
      </ul>
    </DetailCard>
  );
}

/** A file that could not be sent is worth sending again: the connection or the store may do better. */
function mayPass(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.isRetryable || error.status >= 500 || ['UPLOAD_NOT_FOUND', 'UPLOAD_FAILED'].includes(error.code))
  );
}

/** The filled file: chosen, sent, and taken away again. */
function FilledFile({
  upload,
  disabled,
  onFile,
}: {
  upload: ReturnType<typeof useImportFile>;
  disabled: boolean;
  onFile: (file: File | null) => void;
}) {
  const t = useWords();
  // The button that stays: the other two go away with their own press, and leave it the keyboard.
  const chooser = useRef<HTMLButtonElement>(null);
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
        {file
          ? t('filesNameAndSize', { name: file.name, size: formatFileSize(file.size) })
          : t('filesCsvHint')}
      </p>
      <div className="flex flex-wrap gap-2">
        <FileButton
          ref={chooser}
          variant="secondary"
          accept={['.csv', 'text/csv']}
          inputLabel={t('filesChooseCsv')}
          aria-disabled={upload.isPending || disabled}
          onFile={onFile}
        >
          {file ? t('filesChangeDocument') : t('filesChooseCsv')}
        </FileButton>
        {file && !upload.isPending ? (
          <Button variant="tertiary" disabled={disabled} onClick={() => press(null)}>
            {t('filesRemoveDocument')}
          </Button>
        ) : null}
      </div>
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
