import { api, type ApiClient } from '@/lib/api/client';
import type { AcademicYear, YearFields } from './types';

/** AY-01 to AY-05. A change sends the version that was read, so one made meanwhile is not written over. */
export function createAcademicYearsApi(client: ApiClient = api) {
  const one = (id: string) => `academic-years/${encodeURIComponent(id)}`;
  return {
    /** The active years, the latest start first. */
    list: (institutionId: string) =>
      client.data<AcademicYear[]>('academic-years', { query: { institutionId } }),
    create: (institutionId: string, fields: YearFields) =>
      client.data<AcademicYear>('academic-years', { method: 'POST', body: { institutionId, ...fields } }),
    update: (year: AcademicYear, fields: YearFields) =>
      client.data<AcademicYear>(one(year.id), {
        method: 'PATCH',
        body: { version: year.version, ...fields },
      }),
    makeCurrent: (year: AcademicYear) =>
      client.data<AcademicYear>(`${one(year.id)}/make-current`, {
        method: 'POST',
        body: { version: year.version },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const academicYearsApi = createAcademicYearsApi();
