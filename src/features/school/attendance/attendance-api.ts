import { api, type ApiClient } from '@/lib/api/client';
import type { AttendanceClass, MarkChange, NewRegister, Roster, StudentDay, StudentMonth } from './types';

/** ATT-01, ATT-02 and ATT-05 to ATT-09 (API design 10.10 to 10.13). */
export function createAttendanceApi(client: ApiClient = api) {
  const register = (id: string) => `attendance/sessions/${encodeURIComponent(id)}`;
  const student = (id: string) => `students/${encodeURIComponent(id)}/attendance`;
  return {
    month: (studentId: string, month: string) =>
      client.data<StudentMonth>(student(studentId), { query: { month } }),
    day: (studentId: string, date: string) =>
      client.data<StudentDay>(`${student(studentId)}/days/${encodeURIComponent(date)}`),
    sections: (institutionId: string) =>
      client.data<AttendanceClass[]>('attendance/sections', { query: { institutionId } }),
    roster: (sectionId: string, date: string) =>
      client.data<Roster>('attendance/roster', { query: { sectionId, date } }),
    submit: (body: NewRegister, idempotencyKey: string) =>
      client.data<{ rosterCount: number }>('attendance/sessions', { method: 'POST', body, idempotencyKey }),
    correct: (id: string, version: number, changes: MarkChange[]) =>
      client.data<unknown>(`${register(id)}/marks`, { method: 'PATCH', body: { version, changes } }),
    voidRegister: (id: string, version: number, reason: string) =>
      client.data<unknown>(`${register(id)}/void`, { method: 'POST', body: { version, reason } }),
  };
}

export const attendanceApi = createAttendanceApi();
