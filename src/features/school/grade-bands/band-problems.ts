import { formProblems } from '@/lib/api/field-errors';
import type { Translate } from '@/words/words';
import { BAND_LIMITS } from './errors';
import type { GradeBandFields } from './types';

/** What the form can tell is wrong before sending: what is missing, is no number, or is out of its range, as the app does. */
export function bandProblems(t: Translate, fields: GradeBandFields) {
  const typed = (value: string) => value.trim();
  const missing = (value: string) => !typed(value) && t('errorFieldRequired');
  // The fields take digits and a point only, so a number that does not read is a lone point.
  const number = (value: string) => (typed(value) ? Number(typed(value)) : null);
  const noNumber = (value: string) => Number.isNaN(number(value)) && t('errorNumberInvalid');
  const min = number(fields.minPercentage);
  const max = number(fields.maxPercentage);
  const point = number(fields.gradePoint);
  return formProblems({
    name: missing(fields.name),
    minPercentage:
      missing(fields.minPercentage) ||
      noNumber(fields.minPercentage) ||
      (min! > BAND_LIMITS.minPercentage && t('errorGradeBandMinRange')),
    maxPercentage:
      missing(fields.maxPercentage) ||
      noNumber(fields.maxPercentage) ||
      ((max! > BAND_LIMITS.maxPercentage || (min !== null && max! < min)) && t('errorGradeBandMaxRange')),
    gradePoint:
      noNumber(fields.gradePoint) ||
      (point !== null && point > BAND_LIMITS.gradePoint && t('errorGradeBandPointRange')),
  });
}
