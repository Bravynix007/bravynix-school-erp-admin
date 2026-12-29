import { schoolInstitutionsApi } from '../institutions/institutions-api';
import { schoolMastersApi, type MasterEntry } from '../masters/masters-api';
import type { ClassChoice } from './types';

/** The predefined classes of some categories, in the order of the shared lists. */
async function classesOf(categories: MasterEntry[]): Promise<ClassChoice[]> {
  const lists = await Promise.all(
    categories.map(async ({ id, name, code }) => {
      const classes = await schoolMastersApi.list({ type: 'predefined-classes', classCategoryId: id });
      const category = { id, name, code: code ?? '' };
      return classes.map((entry) => ({ id: entry.id, name: entry.name, category }));
    }),
  );
  return lists.flat();
}

/** The predefined classes an Institution can add: those of the categories it offers. */
export async function classChoices(institutionId: string): Promise<ClassChoice[]> {
  const [institution, categories] = await Promise.all([
    schoolInstitutionsApi.get(institutionId),
    schoolMastersApi.list({ type: 'class-categories' }),
  ]);
  const offered = new Set(institution.classesOffered.map((category) => category.id));
  return classesOf(categories.filter((category) => offered.has(category.id)));
}

/** Every predefined class there is, which a holiday can be limited to. */
export async function allClassChoices(): Promise<ClassChoice[]> {
  return classesOf(await schoolMastersApi.list({ type: 'class-categories' }));
}
