import { api, type ApiClient } from '@/lib/api/client';
import type { TimeSlot, TimeSlotFields } from './types';

/** TTS-01 to TTS-04, on the Institution's current academic year. */
export function createTimeSlotsApi(client: ApiClient = api) {
  const one = (id: string) => `timetable/time-slots/${encodeURIComponent(id)}`;
  return {
    /** The active periods, the earliest start first. */
    list: (institutionId: string) =>
      client.data<TimeSlot[]>('timetable/time-slots', { query: { institutionId } }),
    create: (institutionId: string, { periodNo, label, startTime, endTime, isBreak }: TimeSlotFields) =>
      client.data<TimeSlot>('timetable/time-slots', {
        method: 'POST',
        body: {
          institutionId,
          periodNo: Number(periodNo),
          startTime,
          endTime,
          isBreak,
          // A period without a name sends none.
          label: label.trim() || undefined,
        },
      }),
    /** The times and the name, with the version that was read. The number and the break mark stay. */
    update: (slot: TimeSlot, { label, startTime, endTime }: TimeSlotFields) =>
      client.data<TimeSlot>(one(slot.id), {
        method: 'PATCH',
        // `null` clears the name.
        body: { version: slot.version, startTime, endTime, label: label.trim() || null },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const timeSlotsApi = createTimeSlotsApi();
