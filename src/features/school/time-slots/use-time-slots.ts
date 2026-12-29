'use client';

import { useQuery } from '@tanstack/react-query';
import { currentYearKey } from '../academic-years/use-academic-years';
import { useListChange } from '../use-list-change';
import { timeSlotsApi } from './time-slots-api';
import type { TimeSlot, TimeSlotFields } from './types';

const slotsKey = (institutionId: string) => [...currentYearKey(institutionId), 'time-slots'] as const;

export function useTimeSlots(institutionId: string) {
  return useQuery({
    queryKey: slotsKey(institutionId),
    queryFn: () => timeSlotsApi.list(institutionId),
  });
}

/** TTS-02, or TTS-03 when `slot` is given. */
export function useSaveTimeSlot(institutionId: string) {
  return useListChange(
    slotsKey(institutionId),
    ({ slot, fields }: { slot?: TimeSlot; fields: TimeSlotFields }) =>
      slot ? timeSlotsApi.update(slot, fields) : timeSlotsApi.create(institutionId, fields),
  );
}

export function useDeactivateTimeSlot(institutionId: string) {
  return useListChange(slotsKey(institutionId), (slot: TimeSlot) => timeSlotsApi.deactivate(slot.id));
}
