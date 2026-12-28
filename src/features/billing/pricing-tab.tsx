'use client';

import { useRef, useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { Timeline, type TimelineEntry } from '@/components/ui/timeline';
import { useToast } from '@/components/ui/toast';
import { formatCount } from '@/lib/format/count';
import { formatMoney } from '@/lib/format/money';
import { formatSchoolDate } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { sumDue } from './due-math';
import { rateSpans, type RateSpan, type RateState } from './rate-history';
import { RateDialog } from './rate-dialog';
import { emptyRate, rateFormOf } from './rate-form';
import type { PriceRate } from './types';
import { useDeleteRate, useEditRate, useRateHistory, useSetRate } from './use-pricing';

const STATE_TONE: Record<RateState, StatusTone> = {
  'In force': 'success',
  Scheduled: 'info',
  Closed: 'neutral',
};

const DUPLICATE = 'A rate already starts on this date. Choose another day.';

const SET_RATE_OVERRIDES = {
  DUPLICATE,
  INVALID_STATE: 'This Institution or its Society is deactivated, so it takes no new rate.',
  NOT_FOUND: 'This Institution no longer exists.',
};

/** What refuses a change to a scheduled rate, whether it is edited or deleted. */
const CHANGE_RATE_OVERRIDES = {
  RATE_STARTED: 'This rate has already started, so it can no longer be edited or deleted.',
  RATE_IN_USE: 'A due was raised with this rate. Cancel that due first; a paid due keeps its rate.',
  NOT_FOUND: 'This rate is no longer here. It may already have been edited or deleted.',
};

const EDIT_RATE_OVERRIDES = {
  ...CHANGE_RATE_OVERRIDES,
  DUPLICATE,
  INVALID_STATE: 'This Institution or its Society is deactivated, so its rates cannot be edited.',
};

function period(span: RateSpan): string {
  const from = formatSchoolDate(span.rate.effectiveFromDate);
  if (span.state === 'Scheduled') return `Starts ${from}`;
  return span.endsOn === null ? `From ${from}` : `${from} to ${formatSchoolDate(span.endsOn)}`;
}

/**
 * The Pricing tab of an Institution (PLT-22, PLT-23, PLT-59, PLT-60; PRD 9.2): the rate in force, what it comes to for
 * the active students, and the history of every rate. There is one rate per student and no billing cycle. A scheduled
 * rate can be edited or deleted. `canChange` is false for a deactivated Institution, which takes no new or edited rate; deleting stays.
 */
export function PricingTab({
  institutionId,
  institutionName,
  canChange,
  activeStudents,
}: {
  institutionId: string;
  institutionName: string;
  canChange: boolean;
  activeStudents: number;
}) {
  const history = useRateHistory(institutionId);
  const setRate = useSetRate(institutionId);
  const editRate = useEditRate(institutionId);
  const deleteRate = useDeleteRate(institutionId);
  const toast = useToast();
  const attempt = useGuardedWrite();
  const [setting, setSetting] = useState(false);
  const [editing, setEditing] = useState<PriceRate | null>(null);
  const [deleting, setDeleting] = useState<PriceRate | null>(null);
  const region = useRef<HTMLDivElement>(null);

  // A rate that was edited or deleted, here or by someone else, takes its buttons with it, so focus may have nowhere
  // to return to when the dialog closes (DESIGN.md 15).
  const keepFocus = () =>
    window.setTimeout(() => {
      if (document.activeElement === document.body) region.current?.focus();
    }, 0);
  const closeEdit = () => {
    editRate.reset();
    setEditing(null);
    keepFocus();
  };
  const closeDelete = () => {
    deleteRate.reset();
    setDeleting(null);
    keepFocus();
  };

  if (history.isPending) {
    return (
      <div role="status" aria-label="Loading the rates" className="flex flex-col gap-4 pt-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  // A read that fails after a write keeps what is on screen, so an open dialog and what was typed in it stay.
  if (history.isError && !history.data) {
    return (
      <div className="pt-4">
        <LoadFailed
          error={history.error}
          onRetry={() => void history.refetch()}
          list={{ href: '/institutions', label: 'Institutions' }}
        />
      </div>
    );
  }

  const spans = rateSpans(history.data);
  const current = spans.find((span) => span.state === 'In force');
  const students = `${formatCount(activeStudents)} active ${activeStudents === 1 ? 'student' : 'students'}`;
  const atRate = current && sumDue(activeStudents, current.rate.ratePerStudentAmount, '0');
  const upcoming = spans.filter((span) => span.state === 'Scheduled');
  const setButton = canChange ? (
    <Button variant={current ? 'secondary' : 'primary'} onClick={() => setSetting(true)}>
      Set new rate
    </Button>
  ) : null;

  const entries: TimelineEntry[] = spans.map((span) => ({
    id: span.rate.id,
    action: (
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium tabular">{formatMoney(span.rate.ratePerStudentAmount)}</span>
        <span className="text-ink-secondary">per student</span>
        <StatusChip tone={STATE_TONE[span.state]} label={span.state} />
      </span>
    ),
    detail: (
      <>
        <span className="tabular">{period(span)}</span>
        {span.rate.note ? <span className="block wrap-anywhere text-ink">{span.rate.note}</span> : null}
      </>
    ),
    actor: span.rate.createdBy,
    at: span.rate.createdAt,
    tone: STATE_TONE[span.state],
    controls:
      span.state === 'Scheduled' ? (
        <>
          {canChange ? (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Edit the rate that starts ${formatSchoolDate(span.rate.effectiveFromDate)}`}
              onClick={() => setEditing(span.rate)}
            >
              Edit
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Delete the rate that starts ${formatSchoolDate(span.rate.effectiveFromDate)}`}
            onClick={() => setDeleting(span.rate)}
          >
            Delete
          </Button>
        </>
      ) : null,
  }));

  return (
    <div ref={region} role="group" aria-label="Pricing" tabIndex={-1} className="flex flex-col gap-6 pt-4">
      {spans.length === 0 ? (
        <EmptyState
          title="No rate set"
          description={
            canChange
              ? 'Set the rate per student before a due can be raised for this Institution.'
              : 'This Institution, or its Society, is deactivated and has no rate.'
          }
          action={setButton}
        />
      ) : (
        <>
          <section
            aria-label="Rate in force"
            className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-line bg-surface p-6"
          >
            <div>
              <p className="text-caption text-ink-secondary">Rate in force</p>
              {current ? (
                <>
                  <p className="mt-1 text-h1 font-semibold tabular">
                    {formatMoney(current.rate.ratePerStudentAmount)}{' '}
                    <span className="text-body font-normal text-ink-secondary">per student</span>
                  </p>
                  <p className="mt-1 text-caption text-ink-secondary">
                    In force since{' '}
                    <span className="tabular">{formatSchoolDate(current.rate.effectiveFromDate)}</span>
                  </p>
                  {atRate ? (
                    <p className="mt-3 text-body tabular">
                      {students} × {formatMoney(current.rate.ratePerStudentAmount)} ={' '}
                      <span className="font-semibold">{formatMoney(atRate.base)}</span>
                    </p>
                  ) : null}
                </>
              ) : (
                <>
                  <p className="mt-1 text-h3 font-semibold">None yet</p>
                  <p className="mt-1 text-caption text-ink-secondary tabular">{students}</p>
                </>
              )}
            </div>
            {setButton}
          </section>
          {current === undefined ? (
            <InlineAlert tone="warning">
              No rate is in force. A due cannot be raised for this Institution until the first rate starts on{' '}
              {formatSchoolDate(upcoming.at(-1)!.rate.effectiveFromDate)}.
            </InlineAlert>
          ) : null}
          <InlineAlert tone="info">
            Dues keep the rate in force on their period start date. A new rate applies only to dues for
            periods starting on or after its date; dues already raised are not changed.
          </InlineAlert>
          <section aria-label="Rate history" className="flex flex-col gap-3">
            <h2 className="text-h3 font-semibold">Rate history</h2>
            <Timeline label="Rate history" entries={entries} />
            <p className="text-caption text-ink-tertiary">
              {spans.length} {spans.length === 1 ? 'rate' : 'rates'} on file. A rate can be edited or deleted
              until it starts, unless a due was raised with it.
            </p>
          </section>
        </>
      )}

      {setting ? (
        <RateDialog
          title={`Set a new rate for ${institutionName}`}
          description="Dues raised from now on for a period starting on or after this date use it. Dues already raised keep their rate."
          submitLabel="Set rate"
          initial={emptyRate()}
          write={{ pending: setRate.isPending, error: setRate.error, overrides: SET_RATE_OVERRIDES }}
          onEdit={() => {
            if (setRate.isError) setRate.reset();
          }}
          onClose={() => {
            setRate.reset();
            setSetting(false);
          }}
          onSubmit={(body) =>
            attempt(
              (settled) => setRate.mutate(body, settled),
              () => {
                setSetting(false);
                toast.success('Rate set');
              },
            )
          }
        />
      ) : null}

      {editing ? (
        <RateDialog
          title={`Edit the rate of ${institutionName}`}
          description="It can be edited until it starts. Once the date is today or earlier, it stays as it is."
          submitLabel="Save rate"
          initial={rateFormOf(editing)}
          write={{ pending: editRate.isPending, error: editRate.error, overrides: EDIT_RATE_OVERRIDES }}
          onEdit={() => {
            if (editRate.isError) editRate.reset();
          }}
          onClose={closeEdit}
          onSubmit={(body) =>
            attempt(
              (settled) => editRate.mutate({ rateId: editing.id, body }, settled),
              () => {
                closeEdit();
                toast.success('Rate saved');
              },
            )
          }
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          open
          title="Delete this rate?"
          consequence={`${formatMoney(deleting.ratePerStudentAmount)} per student, due to start on ${formatSchoolDate(deleting.effectiveFromDate)}, will not be charged.`}
          confirmLabel="Delete rate"
          tone="danger"
          loading={deleteRate.isPending}
          onCancel={closeDelete}
          onConfirm={() =>
            attempt(
              (settled) => deleteRate.mutate(deleting.id, settled),
              () => {
                closeDelete();
                toast.success('Rate deleted');
              },
            )
          }
        >
          {deleteRate.isError ? (
            <WriteError error={deleteRate.error} overrides={CHANGE_RATE_OVERRIDES} />
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
