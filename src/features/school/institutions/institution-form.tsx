'use client';

import type { Route } from 'next';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useServerErrors } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorBanner } from '@/components/ui/error-banner';
import { LinkButton } from '@/components/ui/link-button';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { reveal } from '@/lib/dom/reveal';
import { useWords } from '@/words/words';
import type { MasterEntry } from '../masters/masters-api';
import { PlaceFields } from '../masters/place-fields';
import { useMasterEntries } from '../masters/use-masters';
import { BOARD_CODES, boardName } from './board';
import { institutionErrorMessage } from './errors';
import { valuesOf, type InstitutionValues } from './institution-values';
import type { Institution } from './types';

/** The fields the form shows an error under, named as the API names them. */
const FIELDS = new Set([
  'name',
  'code',
  'place',
  'boardCode',
  'affiliationNumber',
  'gstin',
  'email',
  'phone',
  'phone.countryCode',
  'phone.number',
  'telephone',
  'classesOffered',
  'address.line1',
  'address.line2',
  'address.pincode',
  'address.countryId',
  'address.stateId',
  'address.cityId',
]);

/** A failed save that the fields below say for themselves needs no banner above them. */
function saidUnderFields(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.fieldErrors.length > 0 &&
    error.fieldErrors.every((one) => FIELDS.has(one.field))
  );
}

/** Adds an Institution, or changes `existing` (INS-02, INS-04). The saving is the screen's. */
export function InstitutionForm({
  existing,
  categories: shown,
  saving,
  error,
  onSave,
  onReload,
  cancelHref,
}: {
  existing?: Institution;
  categories: MasterEntry[];
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  onSave: (values: InstitutionValues) => void;
  /** Starts the form again from what is stored, after someone else saved first. */
  onReload?: () => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [values, setValues] = useState(() => valuesOf(existing));
  const countries = useMasterEntries({ type: 'countries' });
  const server = useServerErrors(error);
  const form = useRef<HTMLFormElement>(null);

  // A long form: what was refused may be out of sight of the Save button.
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);

  const sole = countries.data?.length === 1 ? countries.data[0]!.id : null;
  const countryId = values.countryId === undefined ? sole : values.countryId;
  // A category the Institution offers stays in the list after it was hidden, so it can be kept.
  const categories = [
    ...shown,
    ...(existing?.classesOffered ?? []).filter(
      (offered) => !shown.some((category) => category.id === offered.id),
    ),
  ];

  const change = (patch: Partial<InstitutionValues>, ...fields: string[]) => {
    setValues((held) => ({ ...held, ...patch }));
    server.edit(...fields);
  };
  const field = (key: keyof InstitutionValues & string, name: string = key) => ({
    value: values[key] as string,
    error: server.of(name),
    onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }, name),
  });
  const categoriesError = server.of('classesOffered');
  const categoriesErrorId = useId();

  return (
    <form
      ref={form}
      noValidate
      className="flex max-w-3xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        // The place is sent with the rest, so nothing is saved before its lists are read.
        if (!saving && countries.data) onSave({ ...values, countryId });
      }}
    >
      {error && !saidUnderFields(error) ? (
        <div ref={reveal}>
          <ErrorBanner
            message={institutionErrorMessage(t, error)}
            code={error instanceof ApiError ? error.code : undefined}
            action={
              onReload && error instanceof ApiError && error.code === 'VERSION_CONFLICT' ? (
                <Button variant="secondary" size="sm" onClick={onReload}>
                  {t('institutionReload')}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      <Section title={t('institutionFormBasics')}>
        <TextField label={t('institutionName')} requiredMark className="sm:col-span-2" {...field('name')} />
        <TextField
          label={t('institutionCode')}
          // The code is set when the Institution is added and never changed.
          readOnly={existing !== undefined}
          requiredMark={existing === undefined}
          hint={existing ? undefined : t('institutionCodeHelper')}
          inputClassName="font-mono"
          autoCapitalize="characters"
          {...field('code')}
        />
        <TextField label={t('institutionPlace')} {...field('place')} />
        <Select
          label={t('institutionBoard')}
          placeholder={t('institutionBoardNone')}
          options={BOARD_CODES.map((code) => ({ value: String(code), label: boardName(t, code)! }))}
          {...field('boardCode')}
        />
        <TextField
          label={t('institutionAffiliation')}
          inputClassName="font-mono"
          {...field('affiliationNumber')}
        />
        <TextField label={t('institutionGstin')} inputClassName="font-mono uppercase" {...field('gstin')} />
      </Section>

      <Section title={t('institutionClassesOffered')}>
        <fieldset className="min-w-0 sm:col-span-2">
          <legend className="sr-only">{t('institutionClassesOffered')}</legend>
          {categories.length === 0 ? (
            <p className="text-body">{t('institutionNoCategories')}</p>
          ) : (
            categories.map((category) => (
              <Checkbox
                key={category.id}
                // Marked on the boxes: a refused save takes the focus to the first, and a group cannot take it.
                aria-invalid={categoriesError ? true : undefined}
                aria-describedby={categoriesError ? categoriesErrorId : undefined}
                label={<span className="wrap-anywhere">{category.name}</span>}
                checked={values.classesOffered.includes(category.id)}
                onChange={(event) =>
                  change(
                    {
                      classesOffered: event.target.checked
                        ? [...values.classesOffered, category.id]
                        : values.classesOffered.filter((id) => id !== category.id),
                    },
                    'classesOffered',
                  )
                }
              />
            ))
          )}
          {categoriesError ? (
            <p id={categoriesErrorId} role="alert" className="text-caption text-error">
              {categoriesError}
            </p>
          ) : null}
        </fieldset>
      </Section>

      <Section title={t('addressSection')}>
        <TextField
          label={t('addressLine1')}
          requiredMark
          className="sm:col-span-2"
          autoComplete="address-line1"
          {...field('line1', 'address.line1')}
        />
        <TextField
          label={t('addressLine2')}
          className="sm:col-span-2"
          autoComplete="address-line2"
          {...field('line2', 'address.line2')}
        />
        <PlaceFields
          value={{ countryId, stateId: values.stateId, cityId: values.cityId }}
          onChange={(place, changed) => change(place, `address.${changed}`)}
          errors={{
            countryId: server.of('address.countryId'),
            stateId: server.of('address.stateId'),
            cityId: server.of('address.cityId'),
          }}
        />
        <TextField
          label={t('addressPincode')}
          inputMode="numeric"
          autoComplete="postal-code"
          inputClassName="font-mono"
          {...field('pincode', 'address.pincode')}
        />
      </Section>

      <Section title={t('institutionContact')}>
        <TextField label={t('profileEmail')} type="email" className="sm:col-span-2" {...field('email')} />
        <TextField
          label={t('phoneCountryCode')}
          inputMode="numeric"
          prefix="+"
          {...field('phoneCountryCode', 'phone.countryCode')}
        />
        <TextField
          label={t('phoneNumber')}
          type="tel"
          value={values.phoneNumber}
          // The API can refuse the phone as a whole; that is said here too.
          error={server.of('phone.number') ?? server.of('phone')}
          onChange={(event) => change({ phoneNumber: event.target.value }, 'phone.number', 'phone')}
        />
        <TextField label={t('institutionTelephone')} type="tel" {...field('telephone')} />
      </Section>

      <div className="flex flex-wrap justify-end gap-3">
        <LinkButton href={cancelHref} variant="secondary">
          {t('cancel')}
        </LinkButton>
        <Button type="submit" loading={saving} aria-disabled={!countries.data || undefined}>
          {t('institutionSave')}
        </Button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-6">
      <h2 className="mb-4 text-h3 font-semibold">{title}</h2>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </div>
  );
}
