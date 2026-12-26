'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FileButton } from '@/components/ui/file-button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { formatFileSize } from '@/lib/format/count';
import { formatStamp } from '@/lib/format/date';
import { DOCUMENT_TYPES } from '@/lib/files/upload-file';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { DueFileActions } from './due-file-actions';
import { DueFileError } from './due-file-error';
import { PROOF_ERROR_COPY, PROOF_HINT, SHOW_TO_SCHOOL } from './dues-copy';
import type { Due, DueProof } from './types';
import { useAttachProof, useRemoveProof, useShowProof } from './use-dues';

const kindOf = (contentType: string) => (contentType === 'application/pdf' ? 'PDF' : 'Picture');

/**
 * PLT-65 to PLT-67 and PLT-73: the proof that a Paid due was paid. It is BravyNix's own record until "Show to school"
 * is on, and can be added, looked at, saved, shown, replaced or removed at any time.
 */
export function DueProofSection({
  due,
  onReload,
}: {
  due: Due;
  /** Reads the due again. */
  onReload: () => void;
}) {
  const toast = useToast();
  const attach = useAttachProof(due.id);
  const remove = useRemoveProof(due.id);
  const show = useShowProof(due.id);
  const attempt = useGuardedWrite();
  const [asking, setAsking] = useState(false);
  const fileButton = useRef<HTMLButtonElement>(null);
  const proof = due.paymentProof;
  const busy = attach.isPending || remove.isPending;

  const choose = (file: File) => {
    remove.reset();
    show.reset();
    attempt(
      (settled) => attach.mutate({ institutionId: due.institution.id, file }, settled),
      () => toast.success('Payment proof saved'),
    );
  };
  function closeRemove() {
    remove.reset();
    setAsking(false);
  }
  function reload() {
    attach.reset();
    show.reset();
    closeRemove();
    onReload();
  }
  function removed() {
    // The button that asked is gone with the proof, so focus goes to the one that remains.
    flushSync(() => setAsking(false));
    fileButton.current?.focus();
    toast.success('Payment proof removed');
  }
  const changeWhoSees = (shown: boolean) =>
    attempt(
      (settled) => show.mutate(shown, settled),
      () =>
        toast.success(shown ? 'The school can now open the proof' : 'The proof is hidden from the school'),
    );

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
          <DueFileActions
            file="proof"
            dueId={due.id}
            name={`Payment proof for ${due.invoiceNo}`}
            noun="proof"
            errorCopy={PROOF_ERROR_COPY}
            onReload={onReload}
          />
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
              show.reset();
              setAsking(true);
            }}
          >
            Remove
          </Button>
        ) : null}
      </div>
      {attach.isError ? (
        <DueFileError error={attach.error} errorCopy={PROOF_ERROR_COPY} onReload={reload} />
      ) : null}
      {proof ? (
        <div>
          <Switch
            label={SHOW_TO_SCHOOL}
            // What was just chosen, while it is being saved.
            checked={show.isPending ? show.variables : proof.showToSchool}
            onChange={changeWhoSees}
          />
        </div>
      ) : null}
      {show.isError ? (
        <DueFileError error={show.error} errorCopy={PROOF_ERROR_COPY} onReload={reload} />
      ) : null}

      <ConfirmDialog
        open={asking}
        title="Remove the payment proof?"
        consequence="The file is deleted. The due stays paid, and you can attach another proof later."
        confirmLabel="Remove proof"
        tone="danger"
        loading={remove.isPending}
        onCancel={closeRemove}
        onConfirm={() => attempt((settled) => remove.mutate(undefined, settled), removed)}
      >
        {remove.isError ? (
          <DueFileError error={remove.error} errorCopy={PROOF_ERROR_COPY} onReload={reload} />
        ) : null}
      </ConfirmDialog>
    </section>
  );
}

function ProofFacts({ proof }: { proof: DueProof }) {
  return (
    <>
      {kindOf(proof.contentType)}, {formatFileSize(proof.sizeBytes)}. Added by{' '}
      {formatStamp(proof.attachedBy, proof.attachedAt)}.{' '}
      {proof.showToSchool ? 'The Society’s Owners can open it.' : 'Only BravyNix admins can see it.'}
    </>
  );
}
