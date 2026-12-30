import { fromPaise, toPaise } from '@/lib/format/money';
import type { Translate } from '@/words/words';
import type { ErrorWords } from '../errors';
import { APPLY_TO, type ApplyTo, type FeeStructure, type InstalmentDate, type NewFeeCategory } from './types';

/** The most a structure holds (API design 10.17). */
export const MAX_CATEGORIES = 20;
export const MAX_INSTALMENTS = 12;
export const MAX_CATEGORY_NAME = 60;
/** An amount has up to ten digits of rupees and two of paise. */
const AMOUNT_DIGITS = 10;

/** Whether a typed amount is still short enough to take. */
export const fitsAmount = (amount: string) => amount.split('.')[0]!.length <= AMOUNT_DIGITS;

/** One category as it is typed. `key` is the form's own; `id` is that of a category the structure already has. */
export interface CategoryRow {
  key: number;
  id?: string;
  name: string;
  amount: string;
  discount: string;
}

export interface FeeFormValues {
  academicYearId: string;
  classId: string;
  applyTo: ApplyTo;
  sectionId: string;
  categories: CategoryRow[];
  /** A due date per instalment, `YYYY-MM-DD`; '' while not chosen. */
  dates: string[];
}

export const emptyCategory = (key: number): CategoryRow => ({ key, name: '', amount: '', discount: '' });

/** What the form opens with: the structure's own, or one of the year, class and section asked for. */
export function startValues(
  from: FeeStructure | { academicYearId: string; classId: string; sectionId: string },
): FeeFormValues {
  if ('categories' in from) {
    return {
      academicYearId: from.academicYearId,
      classId: from.classId,
      applyTo: from.applyTo,
      sectionId: from.sectionId ?? '',
      categories: from.categories.map((category, key) => ({
        key,
        id: category.id,
        name: category.categoryName,
        amount: category.amount,
        discount: toPaise(category.discountAmount) ? category.discountAmount : '',
      })),
      dates: from.instalments.map((instalment) => instalment.dueDate),
    };
  }
  return {
    ...from,
    applyTo: from.sectionId ? APPLY_TO.wholeSection : APPLY_TO.wholeClass,
    categories: [emptyCategory(0)],
    dates: [''],
  };
}

/** A typed amount in paise, a point with no digit before or after it read as one would read it; alone, it is none. */
export const typedPaise = (text: string) =>
  text === '.' ? undefined : toPaise(text.replace(/^\./, '0.').replace(/\.$/, ''));

/**
 * The values without a year, class or section that is no longer offered: closed or removed while the form was open,
 * it is to be chosen again.
 */
export function offeredValues(
  values: FeeFormValues,
  years: { id: string }[],
  classes: { id: string }[],
  sections: { id: string; classId: string }[],
): FeeFormValues {
  const kept = (id: string, list: { id: string }[]) => (list.some((one) => one.id === id) ? id : '');
  const classId = kept(values.classId, classes);
  return {
    ...values,
    academicYearId: kept(values.academicYearId, years),
    classId,
    sectionId: kept(
      values.sectionId,
      sections.filter((section) => section.classId === classId),
    ),
  };
}

/** The categories less their discounts; what is not an amount counts as nothing. */
export function totalOf(categories: CategoryRow[]): string {
  return fromPaise(
    categories.reduce((total, category) => {
      const amount = typedPaise(category.amount) ?? 0n;
      const discount = typedPaise(category.discount) ?? 0n;
      return total + amount - (discount > amount ? amount : discount);
    }, 0n),
  );
}

/** The categories as the API takes them: the name trimmed, two decimals, no discount as `0.00`. */
export function categoriesOf(values: FeeFormValues): NewFeeCategory[] {
  return values.categories.map((category, index) => ({
    ...(category.id ? { id: category.id } : {}),
    categoryName: category.name.trim(),
    amount: fromPaise(typedPaise(category.amount)!),
    discountAmount: fromPaise(typedPaise(category.discount) ?? 0n),
    displayOrder: index + 1,
  }));
}

export const instalmentsOf = (values: FeeFormValues): InstalmentDate[] =>
  values.dates.map((dueDate, index) => ({ instalmentNo: index + 1, dueDate }));

/**
 * What is wrong before anything is sent, under the API's names of the fields (PRD 8.2). `chooseScope` is false for a
 * structure that exists, whose year, class and section are fixed; `year` holds the academic year's first and last
 * day; `halves` are the dates only partly typed.
 */
export function feeProblems(
  t: Translate,
  values: FeeFormValues,
  {
    chooseScope,
    year,
    halves,
  }: {
    chooseScope: boolean;
    year: { startDate: string; endDate: string } | undefined;
    halves: Record<string, string>;
  },
): Record<string, string> {
  const problems: Record<string, string> = {};
  if (chooseScope) {
    if (!values.academicYearId) problems.academicYearId = t('feesProblemYear');
    if (!values.classId) problems.classId = t('feesProblemClass');
    if (values.applyTo === APPLY_TO.wholeSection && !values.sectionId) {
      problems.sectionId = t('feesProblemSection');
    }
  }
  const names = new Set<string>();
  values.categories.forEach((category, index) => {
    const field = (name: string) => `categories[${index}].${name}`;
    const name = category.name.trim().toLowerCase();
    if (!name) problems[field('categoryName')] = t('feesProblemName');
    else if (names.has(name)) problems[field('categoryName')] = t('feesProblemDuplicate');
    names.add(name);
    const amount = typedPaise(category.amount);
    if (!amount) problems[field('amount')] = t('feesProblemAmount');
    if (category.discount.trim()) {
      const discount = typedPaise(category.discount);
      if (discount === undefined || (amount !== undefined && discount > amount)) {
        problems[field('discountAmount')] = t('feesProblemDiscount');
      }
    }
  });
  let before = '';
  values.dates.forEach((date, index) => {
    const field = `instalments[${index}].dueDate`;
    // `YYYY-MM-DD` sorts as the days do.
    if (!date) problems[field] = t('feesProblemDate');
    else if (before && date <= before) problems[field] = t('feesProblemNotAscending');
    else if (year && (date < year.startDate || date > year.endDate)) {
      problems[field] = t('feesProblemOutsideYear');
    }
    before = date;
  });
  return { ...problems, ...halves };
}

/** The app's words for a refusal under one of the form's fields. */
export function feeFieldWords(field: string): ErrorWords {
  const name = field.slice(field.indexOf('.') + 1);
  const words: Partial<Record<string, ErrorWords[string]>> = {
    academicYearId: 'feesProblemYear',
    classId: 'feesProblemClass',
    sectionId: 'feesProblemSection',
    categoryName: 'feesProblemName',
    amount: 'feesProblemAmount',
    discountAmount: 'feesProblemDiscount',
    dueDate: 'feesProblemDate',
  };
  const word = words[name];
  return {
    REQUIRED: word,
    OUT_OF_RANGE: word,
    INVALID_FORMAT: word,
    INVALID_VALUE: word,
    // Said under a choice that was closed or removed while the form was open.
    REFERENCE_INACTIVE: 'errorReferenceInactive',
    SECTION_NOT_IN_CLASS: 'errorSectionNotInClass',
  };
}
