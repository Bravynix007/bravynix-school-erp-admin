import type { ErrorWords } from '../errors';

/** The codes GRD-01 to GRD-04 add to the usual ones (API design 9.4). */
export const BAND_ERRORS: ErrorWords = {
  DUPLICATE: 'errorGradeBandDuplicate',
  GRADE_BAND_OVERLAP: 'errorGradeBandOverlap',
  NOT_FOUND: 'errorGradeBandNotFound',
};

/** The most a percentage and a grade point can be (API design 9.4). */
export const BAND_LIMITS = { minPercentage: 100, maxPercentage: 100, gradePoint: 10 } as const;

const OUT_OF_RANGE = {
  minPercentage: 'errorGradeBandMinRange',
  maxPercentage: 'errorGradeBandMaxRange',
  gradePoint: 'errorGradeBandPointRange',
} as const;

/** Under a field: a taken name, an overlap and a number out of its range are said in the app's words. */
export const bandFieldWords = (field: string): ErrorWords => ({
  ...BAND_ERRORS,
  ...(field in OUT_OF_RANGE ? { OUT_OF_RANGE: OUT_OF_RANGE[field as keyof typeof OUT_OF_RANGE] } : {}),
});
