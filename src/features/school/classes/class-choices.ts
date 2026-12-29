import { schoolInstitutionsApi } from '../institutions/institutions-api';
import { schoolMastersApi } from '../masters/masters-api';
import type { ClassChoice } from './types';

/**
 * The predefined classes an Institution can add: those of the categories it offers, in the order of the shared lists.
 */
export async function classChoices(institutionId: string): Promise<ClassChoice[]> {
  const [institution, categories] = await Promise.all([
    schoolInstitutionsApi.get(institutionId),
    schoolMastersApi.list({ type: 'class-categories' }),
  ]);
  const offered = new Set(institution.classesOffered.map((category) => category.id));
  const lists = await Promise.all(
    categories
      .filter((category) => offered.has(category.id))
      .map(async ({ id, name, code }) => {
        const classes = await schoolMastersApi.list({ type: 'predefined-classes', classCategoryId: id });
        const category = { id, name, code: code ?? '' };
        return classes.map((entry) => ({ id: entry.id, name: entry.name, category }));
      }),
  );
  return lists.flat();
}
