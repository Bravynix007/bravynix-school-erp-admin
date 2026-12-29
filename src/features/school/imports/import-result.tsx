'use client';

import type { Route } from 'next';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/inline-alert';
import { LinkButton } from '@/components/ui/link-button';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { WriteFailed } from '../write-failed';
import { failureText, IMPORT_ERRORS, STOPPED_PART_WAY } from './errors';
import type { ImportKind, ImportRun, RowMistake } from './types';

/** What a check found, or what an import did, said in two lines. */
export function outcomeWords(
  t: ReturnType<typeof useWords>,
  kind: ImportKind,
  run: ImportRun,
  fileName: string,
): { title: string; summary: string } {
  const code = run.error?.code;
  const { importedRows: added, skippedRows: skipped } = run.result;
  if (run.checkOnly) {
    if (code) return { title: t('importCheckFailedTitle'), summary: failureText(t, code) };
    return {
      title:
        skipped === 0
          ? t('importAllReady', { ready: added })
          : t('importSomeReady', { ready: added, mistakes: skipped }),
      summary: t('importFileNothingSaved', { file: fileName }),
    };
  }
  if (!code) return { title: t('importDoneTitle'), summary: kind.done(t, added, skipped) };
  if (code === STOPPED_PART_WAY) {
    return { title: t('importStoppedTitle'), summary: kind.stopped(t, added, skipped) };
  }
  return { title: t('importFailedTitle'), summary: failureText(t, code) };
}

/** What a check found, with nothing saved yet: add the rows that are ready, or choose a corrected file. */
export function ImportChecked({
  kind,
  run,
  fileName,
  adding,
  refused,
  onAdd,
  onAnother,
}: {
  kind: ImportKind;
  run: ImportRun;
  fileName: string;
  /** The ready rows are being sent to be added. */
  adding: boolean;
  /** Why adding them was refused. */
  refused: unknown;
  onAdd: () => void;
  onAnother: () => void;
}) {
  const t = useWords();
  const { importedRows: ready, skippedRows: mistakes } = run.result;
  const canAdd = !run.error && ready > 0;
  const another = mistakes > 0 ? t('importChooseCorrected') : t('importChooseAnother');
  return (
    <Outcome run={run} {...outcomeWords(t, kind, run, fileName)}>
      {refused ? <WriteFailed error={refused} words={IMPORT_ERRORS} /> : null}
      <div className="flex flex-wrap gap-2">
        {canAdd ? (
          <Button loading={adding} onClick={onAdd}>
            {mistakes > 0 ? t('importAddCorrect', { count: ready }) : kind.addAll(t, ready)}
          </Button>
        ) : null}
        <Button variant={canAdd ? 'secondary' : 'primary'} disabled={adding} onClick={onAnother}>
          {another}
        </Button>
      </div>
    </Outcome>
  );
}

/** What the import did: how many were added, the rows that were skipped, and the section capacity warning. */
export function ImportAdded({
  kind,
  run,
  fileName,
  backHref,
  onAnother,
}: {
  kind: ImportKind;
  run: ImportRun;
  fileName: string;
  backHref: Route;
  onAnother: () => void;
}) {
  const t = useWords();
  // A run that read no row added nobody, so the file can simply be chosen again.
  const readNothing = run.error !== null && run.error.code !== STOPPED_PART_WAY;
  return (
    <Outcome run={run} {...outcomeWords(t, kind, run, fileName)}>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={backHref}>{t('importDoneAction')}</LinkButton>
        {readNothing ? (
          <Button variant="secondary" onClick={onAnother}>
            {t('importChooseAnother')}
          </Button>
        ) : null}
      </div>
    </Outcome>
  );
}

/** A summary card with what to do next, over one card for each mistake. */
function Outcome({
  run,
  title,
  summary,
  children,
}: {
  run: ImportRun;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  const t = useWords();
  const { rowErrors, skippedRows, overCapacity } = run.result;
  // More rows can be refused than are listed.
  const listed = new Set(rowErrors.map((mistake) => mistake.row)).size;
  return (
    <>
      <DetailCard title={title}>
        <div className="flex flex-col gap-4">
          <p className="text-body wrap-anywhere">{summary}</p>
          {overCapacity ? <InlineAlert tone="warning">{t('importOverCapacity')}</InlineAlert> : null}
          {listed > 0 && skippedRows > listed ? (
            <p className="text-caption text-ink-secondary">
              {t('importRowErrorsMore', { shown: listed, total: skippedRows })}
            </p>
          ) : null}
          {children}
        </div>
      </DetailCard>
      {rowErrors.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {rowErrors.map((mistake) => (
            <Mistake key={`${mistake.row} ${mistake.column ?? ''}`} mistake={mistake} />
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** One mistake of a refused row: where it is, what the file holds there, what is wrong and how to fix it. */
function Mistake({ mistake: { row, column, value, message, fix } }: { mistake: RowMistake }) {
  const t = useWords();
  return (
    <li className="rounded-md border border-l-4 border-line border-l-error bg-surface p-4">
      <h3 className="text-body font-semibold wrap-anywhere">
        {column === null ? t('importMistakeRow', { row }) : t('importMistakeColumn', { row, column })}
      </h3>
      {column === null ? null : (
        <p className="text-body wrap-anywhere">
          {value === null ? (
            t('importEmptyInFile')
          ) : (
            <WithStrong sentence={t('importInYourFile', { value })} part={value} />
          )}
        </p>
      )}
      <p className="text-body wrap-anywhere text-error">{message}</p>
      {fix ? (
        <p className="text-caption wrap-anywhere text-ink-secondary">{t('importHowToFix', { fix })}</p>
      ) : null}
    </li>
  );
}

/** `sentence` with `part` of it, what the file holds, in bold, so it stands out from the words around it. */
function WithStrong({ sentence, part }: { sentence: string; part: string }) {
  const at = sentence.lastIndexOf(part);
  return (
    <>
      {sentence.slice(0, at)}
      <strong>{part}</strong>
      {sentence.slice(at + part.length)}
    </>
  );
}
