'use client';

import { useId, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusChip } from '@/components/ui/status-chip';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { SLOT_ERRORS } from './errors';
import { TimeSlotDialog } from './time-slot-dialog';
import type { TimeSlot } from './types';
import { useDeactivateTimeSlot, useTimeSlots } from './use-time-slots';

/** School setup → Period timings (TTS-01 to TTS-04), for Owners and Institution Admins. */
export function TimeSlotsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('timeSlotsTitle')} meta={t('timeSlotsDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => <Periods institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function Periods({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const toast = useSchoolToast();
  const list = useTimeSlots(institutionId);
  const deactivate = useDeactivateTimeSlot(institutionId);
  const attempt = useGuardedWrite();
  const nameId = useId();
  // Where the keyboard goes when a change takes away the button that made it.
  const [addButton, keepFocus] = useFocusIfLost<HTMLButtonElement>();
  // What is open: the form, for a new period (`null`) or one of the list, or the question before deactivating one.
  const [editing, setEditing] = useState<TimeSlot | null | undefined>(undefined);
  const [leaving, setLeaving] = useState<TimeSlot | undefined>(undefined);

  const gone = useInstitutionGone(list.error);

  if (list.isPending) return <CardsSkeleton />;
  if (!list.data || gone) {
    return (
      <ReadFailed
        error={list.error}
        // Of the list, a 404 is about the Institution, not about a period.
        words={gone ? undefined : SLOT_ERRORS}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void list.refetch()}
      />
    );
  }

  // What a period is called: its name when the school gave it one, else its number.
  const nameOf = (slot: TimeSlot) => slot.label ?? t('timeSlotName', { number: slot.periodNo });
  const add = (
    <Button ref={addButton} onClick={() => setEditing(null)}>
      {t('timeSlotAdd')}
    </Button>
  );
  const columns: Column<TimeSlot>[] = [
    {
      key: 'period',
      header: t('webPeriod'),
      primary: true,
      cell: (slot) => (
        <span className="flex min-w-0 flex-wrap items-center gap-2 max-md:justify-end">
          <span id={`${nameId}-${slot.id}`} className="font-medium wrap-anywhere">
            {nameOf(slot)}
          </span>
          {slot.isBreak ? <StatusChip tone="neutral" label={t('timeSlotBreakChip')} /> : null}
        </span>
      ),
    },
    {
      key: 'time',
      header: t('webTime'),
      cell: (slot) => (
        <span className="whitespace-nowrap">
          {t('timeSlotTimes', { start: slot.startTime, end: slot.endTime })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('webActions'),
      align: 'end',
      cell: (slot) => {
        const named = { 'aria-describedby': `${nameId}-${slot.id}` };
        return (
          <span className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" {...named} onClick={() => setEditing(slot)}>
              {t('timeSlotEdit')}
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              {...named}
              onClick={() => {
                deactivate.reset();
                setLeaving(slot);
              }}
            >
              {t('timeSlotDeactivate')}
            </Button>
          </span>
        );
      },
    },
  ];

  return (
    <>
      {list.isError ? <RefreshFailed /> : null}
      {list.data.length > 0 ? <div>{add}</div> : null}
      <DataTable
        caption={t('timeSlotsTitle')}
        columns={columns}
        rows={list.data}
        getRowId={(slot) => slot.id}
        empty={
          <EmptyState
            title={t('timeSlotsEmptyTitle')}
            description={t('timeSlotsEmptyMessage')}
            action={add}
          />
        }
      />
      {editing !== undefined ? (
        <TimeSlotDialog
          institutionId={institutionId}
          slot={editing ?? undefined}
          onClose={() => {
            setEditing(undefined);
            keepFocus();
          }}
        />
      ) : null}
      {leaving ? (
        <DeactivateDialog
          title={t('timeSlotDeactivateTitle', { name: nameOf(leaving) })}
          consequence={t('timeSlotDeactivateMessage')}
          confirmLabel={t('timeSlotDeactivate')}
          pending={deactivate.isPending}
          error={deactivate.error}
          words={SLOT_ERRORS}
          onCancel={() => setLeaving(undefined)}
          onConfirm={() =>
            attempt(
              (settled) => deactivate.mutate(leaving, settled),
              () => {
                setLeaving(undefined);
                keepFocus();
                toast(t('timeSlotDeactivated'));
              },
            )
          }
        />
      ) : null}
    </>
  );
}
