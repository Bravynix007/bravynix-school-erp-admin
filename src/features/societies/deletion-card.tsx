'use client';

import { useEffect, useRef, useState } from 'react';
import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { apiErrorMessage } from '@/lib/api/error-copy';
import { formatInstant } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { DELETION_WAIT_DAYS } from './deletion-form';
import { DeletionStatusChip } from './deletion-status-chip';
import { ScheduleDeletionSheet } from './schedule-deletion-sheet';
import { DeletionStatus, type DeletionState, type SocietyDetail } from './types';
import { useCancelDeletion, useDeletionState } from './use-societies';

const DAY_MS = 86_400_000;

const CANCEL_OVERRIDES: Record<string, string> = {
  INVALID_STATE: 'The deletion can no longer be cancelled: it has started, or was already cancelled.',
};

/** Whole days until `due`, counting a part of a day as one. */
const daysLeft = (due: string) => Math.max(0, Math.ceil((new Date(due).getTime() - Date.now()) / DAY_MS));

/**
 * The last card of a deactivated Society's workspace (DESIGN.md 19): schedule the deletion of its data, follow it, or
 * cancel it before it starts.
 */
export function DeletionCard({ society, reload }: { society: SocietyDetail; reload: () => void }) {
  const [scheduling, setScheduling] = useState(false);
  const planned = society.deletionStatus > DeletionStatus.None;
  const state = useDeletionState(society.id, planned);
  const region = useRef<HTMLElement>(null);
  const focusCard = () => window.setTimeout(() => region.current?.focus(), 0);
  // The worker moves a deletion on by itself: when it says more than the page does, read the Society again.
  const found = state.data?.deletionStatus;
  useEffect(() => {
    if (planned && found !== undefined && found !== society.deletionStatus) reload();
  }, [planned, found, society.deletionStatus, reload]);

  const schools = society.institutions.length;

  return (
    <section
      ref={region}
      aria-label="Deletion"
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-h3 font-semibold">Delete this Society’s data</h2>
        <DeletionStatusChip record={society} />
      </div>

      {!planned ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-prose text-body text-ink-secondary">
            Everything of its {schools === 1 ? '1 school' : `${schools} schools`} is deleted{' '}
            {DELETION_WAIT_DAYS} days after you schedule it.
          </p>
          <Button variant="secondary" onClick={() => setScheduling(true)}>
            Schedule deletion
          </Button>
        </div>
      ) : state.data ? (
        <Planned society={society} state={state.data} onCancelled={focusCard} reload={reload} />
      ) : state.isError ? (
        <ErrorBanner
          message={apiErrorMessage(state.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => void state.refetch()}>
              Retry
            </Button>
          }
        />
      ) : (
        <div role="status" aria-label="Loading the deletion">
          <Skeleton className="h-5 w-72" />
        </div>
      )}

      {scheduling ? (
        <ScheduleDeletionSheet
          society={society}
          onClose={() => {
            setScheduling(false);
            // The button that opened the sheet is gone once the deletion is scheduled.
            focusCard();
          }}
          onReload={reload}
        />
      ) : null}
    </section>
  );
}

function Planned({
  society,
  state,
  onCancelled,
  reload,
}: {
  society: SocietyDetail;
  state: DeletionState;
  onCancelled: () => void;
  reload: () => void;
}) {
  const [cancelling, setCancelling] = useState(false);
  const cancel = useCancelDeletion(society.id);
  const toast = useToast();
  const attempt = useGuardedWrite();
  const close = () => {
    cancel.reset();
    setCancelling(false);
  };

  if (state.deletionStatus === DeletionStatus.Deleting) {
    const { progress } = state;
    return (
      <p role="status" className="text-body">
        The data is being deleted
        {progress
          ? `: step ${Math.min(progress.stepsDone + 1, progress.stepsTotal)} of ${progress.stepsTotal}`
          : ''}
        . It can no longer be cancelled.
      </p>
    );
  }
  if (state.deletionStatus !== DeletionStatus.Scheduled || state.deletionDueAt === null) return null;

  const left = daysLeft(state.deletionDueAt);
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-body tabular">
          On {formatInstant(state.deletionDueAt)} IST, {left === 1 ? '1 day' : `${left} days`} left.
        </p>
        {state.scheduledBy && state.scheduledAt ? (
          <p className="text-caption break-words text-ink-secondary">
            Scheduled by {state.scheduledBy.displayName} on {formatInstant(state.scheduledAt)}
          </p>
        ) : null}
      </div>
      <Button variant="secondary" onClick={() => setCancelling(true)}>
        Cancel deletion
      </Button>
      <ConfirmDialog
        open={cancelling}
        title={`Cancel the deletion of ${society.name}?`}
        consequence="The Society stays deactivated and nothing is deleted. The Owners are emailed."
        confirmLabel="Cancel deletion"
        cancelLabel="Keep it scheduled"
        loading={cancel.isPending}
        onCancel={close}
        onConfirm={() =>
          attempt(
            (settled) => cancel.mutate(undefined, settled),
            () => {
              setCancelling(false);
              toast.success('Deletion cancelled');
              onCancelled();
            },
          )
        }
      >
        {cancel.isError ? (
          <WriteError
            error={cancel.error}
            overrides={CANCEL_OVERRIDES}
            onReload={() => {
              close();
              reload();
            }}
          />
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
