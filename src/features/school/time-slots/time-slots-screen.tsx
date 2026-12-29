'use client';

import { PageHeader } from '@/components/shell/page-header';
import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';
import { InstitutionScope } from '../institutions/institution-switcher';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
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
  const list = useTimeSlots(institutionId);
  const deactivate = useDeactivateTimeSlot(institutionId);
  // What a period is called: its name when the school gave it one, else its number.
  const nameOf = (slot: TimeSlot) => slot.label ?? t('timeSlotName', { number: slot.periodNo });
  return (
    <RecordList
      list={list}
      ofInstitution
      errors={SLOT_ERRORS}
      caption={t('timeSlotsTitle')}
      name={{
        header: t('webPeriod'),
        text: nameOf,
        beside: (slot) =>
          slot.isBreak ? <StatusChip tone="neutral" label={t('timeSlotBreakChip')} /> : null,
      }}
      columns={[
        {
          key: 'time',
          header: t('webTime'),
          cell: (slot) => (
            <span className="whitespace-nowrap">
              {t('timeSlotTimes', { start: slot.startTime, end: slot.endTime })}
            </span>
          ),
        },
      ]}
      empty={{ title: t('timeSlotsEmptyTitle'), description: t('timeSlotsEmptyMessage') }}
      addLabel={t('timeSlotAdd')}
      editLabel={t('timeSlotEdit')}
      form={(slot, onClose) => <TimeSlotDialog institutionId={institutionId} slot={slot} onClose={onClose} />}
      deactivation={{
        label: t('timeSlotDeactivate'),
        title: (slot) => t('timeSlotDeactivateTitle', { name: nameOf(slot) }),
        consequence: t('timeSlotDeactivateMessage'),
        done: () => t('timeSlotDeactivated'),
        write: deactivate,
      }}
    />
  );
}
