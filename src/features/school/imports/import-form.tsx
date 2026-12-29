'use client';

import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { FileField } from '../file-field';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { IMPORT_ERRORS } from './errors';
import type { ImportKind } from './types';
import { useSample, type useImportFile } from './use-import';

/** The academic years to choose from, and the one chosen. */
export interface YearChoice {
  years: { id: string; name: string }[];
  /** `''` while none is chosen. */
  yearId: string;
  onYear: (id: string) => void;
}

/** The sample to fill, what goes in each column, and the filled file, with the year it is for if it has one. */
export function ImportForm({
  kind,
  upload,
  year,
  onFile,
  checking,
  refused,
  onCheck,
}: {
  kind: ImportKind;
  upload: ReturnType<typeof useImportFile>;
  /** Left out for records that join no academic year. */
  year?: YearChoice;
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
          <FileField
            upload={upload}
            accept={['.csv', 'text/csv']}
            chooseLabel={t('filesChooseCsv')}
            hint={t('filesCsvHint')}
            disabled={checking}
            onFile={onFile}
          />
          {year ? (
            <Select
              label={t('importYear')}
              requiredMark
              placeholder={t('choiceNone')}
              value={year.yearId}
              disabled={checking}
              onChange={(event) => year.onYear(event.target.value)}
              options={year.years.map((one) => ({ value: one.id, label: one.name }))}
            />
          ) : null}
        </div>
      </DetailCard>
      <div className="flex flex-col items-start gap-3">
        {refused ? <WriteFailed error={refused} words={IMPORT_ERRORS} /> : null}
        <Button loading={checking} disabled={!upload.data || year?.yearId === ''} onClick={onCheck}>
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
