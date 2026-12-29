import type { Translate } from '@/words/words';

/** PRD 11.2: 1 Male, 2 Female, 3 Other. */
export const GENDERS = [1, 2, 3] as const;

/** The blood groups a record can hold (DDD 9.5). */
export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** A gender's name; null for a code that is none of them. */
export function genderName(t: Translate, code: number | null): string | null {
  if (code === 1) return t('genderMale');
  if (code === 2) return t('genderFemale');
  if (code === 3) return t('genderOther');
  return null;
}

/** 1 Father to 6 Other (DDD 9.6). */
export const RELATION_CODES = [1, 2, 3, 4, 5, 6] as const;

const RELATIONS = [
  'relationFather',
  'relationMother',
  'relationGuardian',
  'relationGrandparent',
  'relationSibling',
  'relationOther',
] as const;

/** A guardian's relation to the student: 1 Father to 6 Other; null for a code that is none of them. */
export function relationName(t: Translate, code: number): string | null {
  const key = RELATIONS[code - 1];
  return key ? t(key) : null;
}
