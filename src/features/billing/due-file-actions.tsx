'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { openDownload } from '@/lib/files/open-download';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import type { FileLinks } from './types';
import { DueFileError } from './due-file-error';
import { useFileLinks, useFilePreview, type DueFile } from './use-dues';

interface FileWords {
  file: DueFile;
  dueId: string;
  /** The dialog's title and the name of what it shows, such as "Receipt for BNX/FY2026-27/0007". */
  name: string;
  /** What it is, in a sentence: "proof" or "receipt". */
  noun: string;
  errorCopy: Record<string, string>;
  /** Reads the due again. */
  onReload: () => void;
}

/**
 * Preview and Download of a file of a Paid due: its proof or its receipt. Links are asked for only when one is pressed,
 * and the preview is asked for again each time it is opened.
 */
export function DueFileActions(words: FileWords) {
  const save = useFileLinks(words.file, words.dueId);
  const oneSave = useOneAtATime();
  const [previewing, setPreviewing] = useState(false);

  const download = () =>
    oneSave((release) =>
      save.mutate(undefined, {
        onSuccess: (links) => openDownload(links.downloadUrl),
        onSettled: release,
      }),
    );
  function reload() {
    save.reset();
    setPreviewing(false);
    words.onReload();
  }
  // Shown where the Download that failed was pressed: in the preview while it is open, else under the buttons.
  const saveFailed = save.isError ? (
    <DueFileError error={save.error} errorCopy={words.errorCopy} onReload={reload} />
  ) : null;

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          save.reset();
          setPreviewing(true);
        }}
      >
        Preview
      </Button>
      <Button size="sm" variant="secondary" loading={save.isPending} onClick={download}>
        Download
      </Button>
      {saveFailed && !previewing ? <div className="basis-full">{saveFailed}</div> : null}
      {previewing ? (
        <FilePreview
          {...words}
          onReload={reload}
          onClose={() => setPreviewing(false)}
          onDownload={download}
          saving={save.isPending}
          saveFailed={saveFailed}
        />
      ) : null}
    </>
  );
}

/** The file in the page: a picture as it is, a PDF in the browser's own viewer. Mounted only while open. */
function FilePreview({
  file,
  dueId,
  name,
  noun,
  errorCopy,
  onReload,
  onClose,
  onDownload,
  saving,
  saveFailed,
}: FileWords & {
  onClose: () => void;
  onDownload: () => void;
  saving: boolean;
  saveFailed: ReactNode;
}) {
  const links = useFilePreview(file, dueId);

  return (
    <Dialog
      open
      onClose={onClose}
      size="form"
      title={name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={onDownload} loading={saving}>
            Download
          </Button>
        </>
      }
    >
      {saveFailed ? <div className="mb-3">{saveFailed}</div> : null}
      {links.data ? (
        <FileView links={links.data} name={name} noun={noun} />
      ) : links.isError && !links.isFetching ? (
        <div className="flex flex-col items-start gap-3">
          <DueFileError error={links.error} errorCopy={errorCopy} onReload={onReload} />
          <Button size="sm" variant="secondary" onClick={() => void links.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="status" aria-label={`Loading the ${noun}`}>
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </Dialog>
  );
}

function FileView({ links, name, noun }: { links: FileLinks; name: string; noun: string }) {
  const [broken, setBroken] = useState(false);
  if (links.contentType === 'application/pdf') {
    // Phone browsers mostly have no viewer of their own, and would show an empty box.
    if (navigator.pdfViewerEnabled === false) {
      return <p className="text-body">This browser can’t show a PDF here. Download it to read it.</p>;
    }
    return (
      <iframe
        src={links.previewUrl}
        title={name}
        className="h-[60dvh] w-full rounded-md border border-line"
      />
    );
  }
  if (broken) {
    return <p className="text-body">The picture could not be loaded. Close this and try again.</p>;
  }
  return (
    // A phone screenshot is far taller than the dialog: it takes the dialog's width and scrolls, so it can be read.
    <div
      role="region"
      aria-label={`Picture of the ${noun}`}
      tabIndex={0}
      className="max-h-[60dvh] overflow-y-auto rounded-md border border-line"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a five-minute signed address, which next/image cannot fetch */}
      <img src={links.previewUrl} alt={name} onError={() => setBroken(true)} className="mx-auto max-w-full" />
    </div>
  );
}
