import type { Translate } from '@/words/words';

/** PRD 11.4: 1 Full time, 2 Part time, 3 Visiting, 4 Contract. */
const EMPLOYMENT = [
  'employmentFullTime',
  'employmentPartTime',
  'employmentVisiting',
  'employmentContract',
] as const;

/** The codes, in the order they are offered. */
export const EMPLOYMENT_TYPES = [1, 2, 3, 4];

/** An employment type's name; null for a code that is none of them. */
export function employmentName(t: Translate, code: number | null): string | null {
  const key = code === null ? undefined : EMPLOYMENT[code - 1];
  return key ? t(key) : null;
}
