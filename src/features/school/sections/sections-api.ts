import { api, type ApiClient } from '@/lib/api/client';
import type { Section, SectionFields } from './types';

/** SEC-01 to SEC-04. */
export function createSectionsApi(client: ApiClient = api) {
  const one = (id: string) => `sections/${encodeURIComponent(id)}`;
  const capacity = (typed: string) => (typed ? Number(typed) : null);
  return {
    /** The active sections in the order of the predefined ones. */
    list: (classId: string) => client.data<Section[]>(`classes/${encodeURIComponent(classId)}/sections`),
    create: (classId: string, fields: SectionFields) =>
      // What is empty is left out: the name then comes from the predefined section.
      client.data<Section>('sections', {
        method: 'POST',
        body: {
          classId,
          predefinedSectionId: fields.choiceId,
          displayName: fields.displayName.trim() || undefined,
          capacity: capacity(fields.capacity) ?? undefined,
        },
      }),
    update: (section: Section, fields: SectionFields) =>
      // The class and the predefined section never change; `null` clears the capacity.
      client.data<Section>(one(section.id), {
        method: 'PATCH',
        body: {
          version: section.version,
          displayName: fields.displayName.trim(),
          capacity: capacity(fields.capacity),
        },
      }),
    deactivate: (id: string) => client.data<null>(one(id), { method: 'DELETE' }),
  };
}

export const sectionsApi = createSectionsApi();
