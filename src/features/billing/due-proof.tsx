'use client';

import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { FileButton } from '@/components/ui/file-button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { formatFileSize } from '@/lib/format/count';
import { formatStamp } from '@/lib/format/date';
import { openDownload } from '@/lib/files/open-download';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { useGuardedWrite, useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { PROOF_ERROR_COPY, PROOF_HINT } from './dues-copy';
import type { Due, DueProof, ProofLinks } from './types';
import { useAttachProof, useProofLinks, useProofPreview, useRemoveProof } from './use-dues';

const kindOf = (contentType: string) => (contentType === 'application/pdf' ? 'PDF' : 'Picture');

/**
 * PLT-65 to PLT-67: the proof that a Paid due was paid. It is BravyNix's own record, never shown to the Society, and
 * can be added, looked at, saved, replaced or removed at any time.
 */
export function DueProofSection({ due }: { due: Due }) {
  const toast = useToast();
  const attach = useAttachProof(due.id);
  const remove = useRemoveProof(due.id);
  const save = useProofLinks(due.id);
  const attempt = useGuardedWrite();
  const oneSave = useOneAtATime();
  const [asking, setAsking] = useState<'preview' | 'remove' | null>(null);
  const fileButton = useRef<HTMLButtonElement>(null);
  const proof = due.paymentProof;
  const busy = attach.isPending || remove.isPending;

  const choose = (file: File) => {
    remove.reset();
    attempt(
      (settled) => attach.mutate({ institutionId: due.institution.id, file }, settled),
      () => toast.success('Payment proof saved'),
    );
  };
  const download = () =>
    oneSave((release) =>
      save.mutate(undefined, {
        onSuccess: (links) => openDownload(links.downloadUrl),
        onSettled: release,
      }),
    );
  function closeRemove() {
    remove.reset();
    setAsking(null);
  }
  function removed() {
    // The button that asked is gone with the proof, so focus goes to the one that remains.
    flushSync(() => setAsking(null));
    fileButton.current?.focus();
    toast.success('Payment proof removed');
  }
  // Shown where the Download that failed was pressed: in the preview while it is open, else in the sheet.
  const saveFailed = save.isError ? <WriteError error={save.error} overrides={PROOF_ERROR_COPY} /> : null;

  return (
    <section aria-labelledby="due-proof-heading" className="flex flex-col gap-3">
      <div>
        <h3 id="due-proof-heading" className="text-h3 font-semibold">
          Payment proof
        </h3>
        <p className="text-caption wrap-anywhere text-ink-secondary">
          {proof ? <ProofFacts proof={proof} /> : `No proof attached. ${PROOF_HINT}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {proof ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                save.reset();
                setAsking('preview');
              }}
            >
              Preview
            </Button>
            <Button size="sm" variant="secondary" loading={save.isPending} onClick={download}>
              Download
            </Button>
          </>
        ) : null}
        <FileButton
          ref={fileButton}
          accept={DOCUMENT_TYPES}
          inputLabel="Payment proof file"
          onFile={choose}
          size="sm"
          variant={proof ? 'tertiary' : 'secondary'}
          loading={attach.isPending}
          aria-disabled={busy || undefined}
        >
          {proof ? 'Replace' : 'Add proof'}
        </FileButton>
        {proof ? (
          <Button
            size="sm"
            variant="tertiary"
            aria-disabled={busy || undefined}
            onClick={() => {
              attach.reset();
              setAsking('remove');
            }}
          >
            Remove
          </Button>
        ) : null}
      </div>
      {attach.isError ? <WriteError error={attach.error} overrides={PROOF_ERROR_COPY} /> : null}
      {asking === 'preview' ? null : saveFailed}

      <ConfirmDialog
        open={asking === 'remove'}
        title="Remove the payment proof?"
        consequence="The file is deleted. The due stays paid, and you can attach another proof later."
        confirmLabel="Remove proof"
        tone="danger"
        loading={remove.isPending}
        onCancel={closeRemove}
        onConfirm={() => attempt((settled) => remove.mutate(undefined, settled), removed)}
      >
        {remove.isError ? <WriteError error={remove.error} overrides={PROOF_ERROR_COPY} /> : null}
      </ConfirmDialog>
      {asking === 'preview' && proof ? (
        <ProofPreview
          due={due}
          onClose={() => setAsking(null)}
          onDownload={download}
          saving={save.isPending}
          saveFailed={saveFailed}
        />
      ) : null}
    </section>
  );
}

function ProofFacts({ proof }: { proof: DueProof }) {
  return (
    <>
      {kindOf(proof.contentType)}, {formatFileSize(proof.sizeBytes)}. Added by{' '}
      {formatStamp(proof.attachedBy, proof.attachedAt)}. Only BravyNix admins can see it.
    </>
  );
}

/** The proof in the page: a picture as it is, a PDF in the browser's own viewer. Mounted only while open. */
function ProofPreview({
  due,
  onClose,
  onDownload,
  saving,
  saveFailed,
}: {
  due: Due;
  onClose: () => void;
  onDownload: () => void;
  saving: boolean;
  saveFailed: ReactNode;
}) {
  const links = useProofPreview(due.id);
  const name = `Payment proof for ${due.invoiceNo}`;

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
        <ProofView links={links.data} name={name} />
      ) : links.isError && !links.isFetching ? (
        <div className="flex flex-col items-start gap-3">
          <WriteError error={links.error} overrides={PROOF_ERROR_COPY} />
          <Button size="sm" variant="secondary" onClick={() => void links.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="status" aria-label="Loading the proof">
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </Dialog>
  );
}

function ProofView({ links, name }: { links: ProofLinks; name: string }) {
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
      aria-label="Picture of the proof"
      tabIndex={0}
      className="max-h-[60dvh] overflow-y-auto rounded-md border border-line"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a five-minute signed address, which next/image cannot fetch */}
      <img src={links.previewUrl} alt={name} onError={() => setBroken(true)} className="mx-auto max-w-full" />
    </div>
  );
}
