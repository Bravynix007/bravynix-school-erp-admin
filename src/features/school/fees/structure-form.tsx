'use client';

import { IconMinus, IconPlus } from '@tabler/icons-react';
import type { Route } from 'next';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DateField } from '@/components/ui/date-field';
import { FieldGroup } from '@/components/ui/field';
import { InlineAlert } from '@/components/ui/inline-alert';
import { MoneyField } from '@/components/ui/money-field';
import { Radio } from '@/components/ui/radio';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { formatMoney } from '@/lib/format/money';
import { useWords } from '@/words/words';
import type { AcademicYear } from '../academic-years/types';
import { FormEnd } from '../form-end';
import { AddRow, FormRow } from '../form-row';
import { FormSection } from '../form-section';
import type { useSectionOptions } from '../section-options';
import { useFormRows } from '../use-form-rows';
import { useSchoolForm } from '../use-school-form';
import { FEE_ERRORS } from './errors';
import {
  AMOUNT_DIGITS,
  emptyCategory,
  feeFieldWords,
  feeProblems,
  MAX_CATEGORIES,
  MAX_CATEGORY_NAME,
  MAX_INSTALMENTS,
  offeredValues,
  totalOf,
  type CategoryRow,
  type FeeFormValues,
} from './form-values';
import { APPLY_TO } from './types';

/** An amount as it may be typed: rupees within the API's digits (the field itself keeps to two of paise). */
const fits = (amount: string) => amount.split('.')[0]!.length <= AMOUNT_DIGITS;

/**
 * Adds a fees structure, or changes one that exists (PRD 8.2; FEE-02, FEE-04). The year, class and section of one that
 * exists cannot be changed, so they are only said.
 */
export function StructureForm({
  start,
  scopeName,
  years,
  options,
  saving,
  error: saveError,
  onSave,
  onReload,
  cancelHref,
}: {
  start: FeeFormValues;
  /** Year and class or section of a structure that exists; absent for a new one. */
  scopeName?: string;
  years: AcademicYear[];
  options: Pick<ReturnType<typeof useSectionOptions>, 'classes' | 'sections'>;
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  /** `confirmed` says the students who have paid are to be recalculated. */
  onSave: (values: FeeFormValues, confirmed: boolean) => void;
  /** Starts the form again from what is stored, after someone else saved first. */
  onReload?: () => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [values, setValues] = useState(start);
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError, feeFieldWords);
  // The refusal the question about paid accounts was last answered for.
  const [answered, setAnswered] = useState<unknown>(null);
  const [rows, addCategory] = useFormRows<CategoryRow>({
    list: 'categories',
    rows: values.categories,
    onChange: (change) => setValues((held) => ({ ...held, categories: change(held.categories) })),
    form,
  });

  const change = (patch: Partial<FeeFormValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    form.edit(...fields);
  };
  // A structure that exists keeps its own year, class and section, offered or not.
  const chosen =
    scopeName === undefined ? offeredValues(values, years, options.classes, options.sections) : values;
  const year = years.find((one) => one.id === chosen.academicYearId);
  const sections = options.sections.filter((section) => section.classId === chosen.classId);
  const wholeSection = values.applyTo === APPLY_TO.wholeSection;

  function send(confirmed: boolean) {
    rows.markSent();
    onSave(chosen, confirmed);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const problems = feeProblems(t, chosen, {
      chooseScope: scopeName === undefined,
      year,
      halves: halfTypedDates(body.current, t('webDateIncomplete')),
    });
    // What is wrong is said by the place of each row on the screen, which is the place it would be sent in.
    if (Object.keys(problems).length > 0) rows.markSent();
    if (form.accept(formProblems(problems))) send(false);
  }

  const asked = saveError instanceof ApiError && saveError.code === 'CONFIRMATION_REQUIRED';
  const paid = asked ? saveError.details.paidAccountCount : undefined;
  const shown = new Set([
    ...(scopeName === undefined ? ['academicYearId', 'classId', 'sectionId'] : []),
    ...rows.sentFields(['categoryName', 'amount', 'discountAmount']),
    ...values.dates.map((_, index) => `instalments[${index}].dueDate`),
  ]);

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      {scopeName === undefined ? (
        <FormSection>
          <Select
            label={t('feesFormYear')}
            requiredMark
            placeholder={t('feesFormChoose')}
            value={chosen.academicYearId}
            error={form.errorOf('academicYearId')}
            options={years.map((one) => ({ value: one.id, label: one.name }))}
            onChange={(event) => change({ academicYearId: event.target.value }, 'academicYearId')}
          />
          <Select
            label={t('feesFormClass')}
            requiredMark
            placeholder={t('feesFormChoose')}
            value={chosen.classId}
            error={form.errorOf('classId')}
            options={options.classes.map((one) => ({ value: one.id, label: one.name }))}
            onChange={(event) =>
              change({ classId: event.target.value, sectionId: '' }, 'classId', 'sectionId')
            }
          />
          <FieldGroup label={t('feesFormApplyTo')}>
            {() => (
              <div className="flex flex-wrap gap-x-6">
                {[APPLY_TO.wholeClass, APPLY_TO.wholeSection].map((one) => (
                  <Radio
                    key={one}
                    name="applyTo"
                    label={t(one === APPLY_TO.wholeClass ? 'feesAppliesToClass' : 'feesAppliesToSection')}
                    checked={values.applyTo === one}
                    onChange={() => change({ applyTo: one }, 'sectionId')}
                  />
                ))}
              </div>
            )}
          </FieldGroup>
          {wholeSection ? (
            <Select
              label={t('feesFormSection')}
              requiredMark
              placeholder={t('feesFormChoose')}
              value={chosen.sectionId}
              error={form.errorOf('sectionId')}
              options={sections.map((one) => ({ value: one.id, label: one.name }))}
              onChange={(event) => change({ sectionId: event.target.value }, 'sectionId')}
            />
          ) : null}
        </FormSection>
      ) : (
        <>
          <InlineAlert tone="info">{t('feesFormScopeNote')}</InlineAlert>
          <p className="text-body font-semibold wrap-anywhere">{scopeName}</p>
        </>
      )}

      <FormSection title={t('feesFormCategories')}>
        {values.categories.map((category, index) => {
          // Until a row has been sent, nothing is said of it.
          const bind = rows.field(category);
          const amount = (key: 'amount' | 'discount', name: string) => {
            const { value, error, onChange } = bind(key, name);
            return {
              value,
              error,
              onValueChange: (next: string) => {
                if (fits(next)) onChange({ target: { value: next } } as Parameters<typeof onChange>[0]);
              },
            };
          };
          return (
            <FormRow
              key={category.key}
              title={t('feesFormCategoryTitle', { number: index + 1 })}
              takeFocus={rows.added === category.key}
            >
              <TextField
                label={t('feesFormCategoryName')}
                placeholder={t('feesFormCategoryNameHint')}
                requiredMark
                maxLength={MAX_CATEGORY_NAME}
                className="sm:col-span-2"
                {...bind('name', 'categoryName')}
              />
              <MoneyField label={t('feesFormCategoryAmount')} requiredMark {...amount('amount', 'amount')} />
              <MoneyField label={t('feesFormCategoryDiscount')} {...amount('discount', 'discountAmount')} />
              {values.categories.length > 1 ? (
                <div className="flex justify-end sm:col-span-2">
                  <Button variant="tertiary" size="sm" onClick={() => rows.remove(category.key)}>
                    {t('feesFormRemoveCategory', { number: index + 1 })}
                  </Button>
                </div>
              ) : null}
            </FormRow>
          );
        })}
        <AddRow
          ref={addCategory}
          label={t('feesFormAddCategory')}
          full={values.categories.length >= MAX_CATEGORIES}
          onAdd={() => {
            // A full list's button takes no press.
            if (values.categories.length < MAX_CATEGORIES) rows.add(emptyCategory);
          }}
        />
        <p className="flex justify-between gap-4 text-body font-semibold sm:col-span-2">
          <span>{t('feesFormTotal')}</span>
          <span className="tabular">{formatMoney(totalOf(values.categories))}</span>
        </p>
      </FormSection>

      <FormSection title={t('feesFormInstalments')}>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <span className="mr-auto">{t('feesFormInstalmentCount')}</span>
          {/* Minus, the number and plus go to another line together. */}
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('feesFormInstalmentFewer')}
              aria-disabled={values.dates.length <= 1 || undefined}
              onClick={() =>
                change(
                  { dates: values.dates.slice(0, -1) },
                  `instalments[${values.dates.length - 1}].dueDate`,
                )
              }
            >
              <IconMinus size={16} aria-hidden="true" />
            </Button>
            <output className="min-w-6 text-center font-semibold tabular">{values.dates.length}</output>
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('feesFormInstalmentMore')}
              aria-disabled={values.dates.length >= MAX_INSTALMENTS || undefined}
              onClick={() => change({ dates: [...values.dates, ''] })}
            >
              <IconPlus size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
        {values.dates.map((date, index) => {
          const field = `instalments[${index}].dueDate`;
          return (
            <DateField
              key={index}
              label={t('feesFormInstalmentDue', { number: index + 1 })}
              name={field}
              requiredMark
              value={date}
              min={year?.startDate}
              max={year?.endDate}
              error={form.errorOf(field)}
              onChange={(event) =>
                change(
                  { dates: values.dates.map((one, at) => (at === index ? event.target.value : one)) },
                  field,
                )
              }
            />
          );
        })}
      </FormSection>

      <FormEnd
        error={asked ? null : form.error}
        shown={shown}
        words={FEE_ERRORS}
        onReload={onReload}
        cancelHref={cancelHref}
        saving={saving}
        notReady={false}
      />

      <ConfirmDialog
        open={asked && answered !== saveError}
        title={t('feesConfirmPaidTitle')}
        consequence={t('feesConfirmPaidMessage', { count: typeof paid === 'number' ? paid : 1 })}
        confirmLabel={t('feesConfirmPaidSave')}
        cancelLabel={t('cancel')}
        onCancel={() => setAnswered(saveError)}
        onConfirm={() => {
          setAnswered(saveError);
          send(true);
        }}
      />
    </form>
  );
}
