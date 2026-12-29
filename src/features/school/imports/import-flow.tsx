'use client';

import type { Route } from 'next';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { DetailCard } from '../details';
import { useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { WriteFailed } from '../write-failed';
import { RUN_ERRORS } from './errors';
import { ImportForm, type YearChoice } from './import-form';
import { ImportAdded, ImportChecked, outcomeWords } from './import-result';
import type { ImportKind, ImportRun } from './types';
import { isSettled, useImportFile, useImportRun, useStartImport } from './use-import';

/** The run being followed, and the name of the file it reads. */
interface Attempt {
  importId: string;
  checkOnly: boolean;
  fileName: string;
}

/**
 * Adds records from a CSV file to an Institution: checks it first (IMP-02 with `checkOnly`), then adds the correct
 * rows when asked. Each run is followed until the worker has settled it (IMP-03).
 */
export function ImportFlow({
  kind,
  institutionId,
  backHref,
}: {
  kind: ImportKind;
  institutionId: string;
  /** The list the records are added to. */
  backHref: Route;
}) {
  const t = useWords();
  const years = useAcademicYears(institutionId, { enabled: kind.forYear });
  const gone = useInstitutionGone(years.error);
  const upload = useImportFile(institutionId);
  const [yearChosen, setYear] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const start = useStartImport(kind.changes);
  const keyForSend = useIdempotencyKey(start.error);
  const once = useGuardedWrite();
  const run = useImportRun(attempt?.importId ?? null, kind.changes);
  const settled = run.data && isSettled(run.data) ? run.data : null;
  const view = attempt === null ? 'form' : settled ? 'result' : 'progress';
  const yearId = yearChosen ?? years.data?.find((year) => year.isCurrent)?.id ?? '';

  // What was pressed goes away with each view, and the keyboard with it.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    rescue();
  }, [view, rescue]);

  const send = (checkOnly: boolean) => {
    // Both are there: the buttons wait for them.
    const fileId = upload.data!.id;
    const fileName = upload.variables!.name;
    const body = {
      institutionId,
      importType: kind.type,
      fileId,
      ...(kind.forYear && { academicYearId: yearId }),
      checkOnly,
    };
    const key = keyForSend(`${fileId} ${yearId} ${checkOnly}`);
    once(
      (settledStart) => start.mutate({ body, key }, settledStart),
      (answer: unknown) =>
        setAttempt({ importId: (answer as { importId: string }).importId, checkOnly, fileName }),
    );
  };

  /** Another choice: what was said of the last one no longer holds. */
  const choose = (file: File | null) => {
    start.reset();
    if (file) upload.mutate(file);
    else upload.reset();
  };
  const another = () => {
    setAttempt(null);
    choose(null);
  };

  const form = (year?: YearChoice) => (
    <ImportForm
      kind={kind}
      upload={upload}
      year={year}
      onFile={choose}
      checking={start.isPending}
      refused={start.error}
      onCheck={() => send(true)}
    />
  );

  let content;
  // What is said aloud as the screen changes by itself.
  let said = '';
  if (attempt && settled) {
    said = outcomeWords(t, kind, settled, attempt.fileName).title;
    content = settled.checkOnly ? (
      <ImportChecked
        kind={kind}
        run={settled}
        fileName={attempt.fileName}
        adding={start.isPending}
        refused={start.error}
        onAdd={() => send(false)}
        onAnother={another}
      />
    ) : (
      <ImportAdded
        kind={kind}
        run={settled}
        fileName={attempt.fileName}
        backHref={backHref}
        onAnother={another}
      />
    );
  } else if (attempt) {
    said = t(attempt.checkOnly ? 'importCheckingTitle' : (kind.addingTitle as 'importCheckingTitle'));
    content = (
      <Progress
        title={said}
        note={t(attempt.checkOnly ? 'importCheckLeave' : (kind.leave as 'importCheckLeave'))}
        run={run.data}
        lost={run.error}
        onLookAgain={() => void run.refetch()}
      />
    );
  } else if (!kind.forYear) {
    content = form();
  } else if (gone || (years.isError && !years.data)) {
    content = (
      <ReadFailed
        error={years.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void years.refetch()}
      />
    );
  } else if (!years.data) {
    content = <CardsSkeleton />;
  } else if (years.data.length === 0) {
    content = (
      <EmptyState title={t('studentFormNoPlacesTitle')} description={t('studentFormNoPlacesMessage')} />
    );
  } else {
    content = form({
      years: years.data,
      yearId,
      onYear: (id) => {
        start.reset();
        setYear(id);
      },
    });
  }

  return (
    <div ref={panel} tabIndex={-1} className="flex max-w-[720px] flex-col gap-4 rounded-md">
      <p role="status" className="sr-only">
        {said}
      </p>
      {content}
    </div>
  );
}

/** The check or the import is on: how far the worker has got, and a way to look again when a look failed. */
function Progress({
  title,
  note,
  run,
  lost,
  onLookAgain,
}: {
  title: string;
  note: string;
  run: ImportRun | undefined;
  lost: unknown;
  onLookAgain: () => void;
}) {
  const t = useWords();
  const total = run?.result.totalRows ?? null;
  const reading =
    run && total !== null ? t('importReading', { done: run.result.processedRows, total }) : null;
  return (
    <>
      <DetailCard title={title}>
        <div className="flex flex-col gap-3">
          <p className="text-body">{reading ?? t('importWaiting')}</p>
          {run && total !== null ? (
            <ProgressBar value={run.result.processedRows} max={total} label={title} valueText={reading!} />
          ) : null}
          <p className="text-caption text-ink-secondary">{note}</p>
        </div>
      </DetailCard>
      {lost ? (
        <WriteFailed
          error={lost}
          words={RUN_ERRORS}
          action={
            <Button variant="secondary" size="sm" onClick={onLookAgain}>
              {t('importCheckAgain')}
            </Button>
          }
        />
      ) : null}
    </>
  );
}
