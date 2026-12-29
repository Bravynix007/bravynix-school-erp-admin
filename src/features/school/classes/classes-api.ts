import { api, type ApiClient } from '@/lib/api/client';
import type { ClassFields, SchoolClass } from './types';

/** CLS-01 to CLS-05. */
export function createClassesApi(client: ApiClient = api) {
  const one = (id: string) => `classes/${encodeURIComponent(id)}`;
  return {
    /** The active classes by category, predefined class and stream. */
    list: (institutionId: string) => client.data<SchoolClass[]>('classes', { query: { institutionId } }),
    create: (institutionId: string, fields: ClassFields) =>
      // What is empty is left out: the name then comes from the predefined class.
      client.data<SchoolClass>('classes', {
        method: 'POST',
        body: {
          institutionId,
          predefinedClassId: fields.choiceId,
          streamName: fields.streamName.trim() || undefined,
          displayName: fields.displayName.trim() || undefined,
          code: fields.code.trim() || undefined,
        },
      }),
    /** Up to 50 classes, all or nothing. */
    createMany: (institutionId: string, predefinedClassIds: string[]) =>
      client.data<SchoolClass[]>('classes/bulk', {
        method: 'POST',
        body: {
          institutionId,
          classes: predefinedClassIds.map((predefinedClassId) => ({ predefinedClassId })),
        },
      }),
    update: (schoolClass: SchoolClass, fields: ClassFields) =>
      // The predefined class and the stream never change; `null` clears the code.
      client.data<SchoolClass>(one(schoolClass.id), {
        method: 'PATCH',
        body: {
          version: schoolClass.version,
          displayName: fields.displayName.trim(),
          code: fields.code.trim() || null,
        },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const classesApi = createClassesApi();
