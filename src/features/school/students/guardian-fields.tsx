'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { useWords } from '@/words/words';
import { PhoneFields, type Bound } from '../person-fields';
import { RELATION_CODES, relationName } from '../person-names';
import type { GuardianValues } from './student-values';

/** The text fields of a guardian. */
type GuardianText = Exclude<keyof GuardianValues, 'key' | 'isPrimary' | 'isEmergencyContact'>;

/** One guardian of a new student. */
export function GuardianFields({
  number,
  guardian,
  field,
  onPrimary,
  onEmergency,
  onRemove,
  takeFocus,
}: {
  /** The row's place in the list, from 1. */
  number: number;
  guardian: GuardianValues;
  /** `name` is what the API calls the field, where it differs. */
  field: (key: GuardianText, name?: string) => Bound;
  onPrimary: () => void;
  onEmergency: (value: boolean) => void;
  /** Absent for the only one there is. */
  onRemove?: () => void;
  /** A row just added gets the keyboard. */
  takeFocus: boolean;
}) {
  const t = useWords();
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (takeFocus) first.current?.focus();
  }, [takeFocus]);
  return (
    <fieldset className="min-w-0 border-t border-line-subtle pt-4 first-of-type:border-t-0 first-of-type:pt-0 sm:col-span-2">
      <legend className="float-left mb-4 w-full text-body font-semibold">
        {t('studentGuardianRow', { number })}
      </legend>
      <div className="clear-left grid gap-5 sm:grid-cols-2">
        <TextField ref={first} label={t('personFirstName')} requiredMark {...field('firstName')} />
        <TextField label={t('personLastName')} {...field('lastName')} />
        <Select
          label={t('studentGuardianRelation')}
          requiredMark
          placeholder={t('choiceNone')}
          options={RELATION_CODES.map((code) => ({ value: String(code), label: relationName(t, code)! }))}
          {...field('relation')}
        />
        <PhoneFields
          countryCode={field('countryCode', 'phone.countryCode')}
          number={field('number', 'phone.number')}
          alternate={field('alternatePhone')}
        />
        <TextField
          label={t('studentGuardianEmail')}
          type="email"
          autoComplete="off"
          hint={t('studentGuardianEmailHelper')}
          {...field('email')}
        />
        <TextField label={t('studentGuardianOccupation')} {...field('occupation')} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
          {/* Exactly one guardian is primary: another is chosen to take the mark, so it is never switched off. */}
          <Switch
            label={t('studentGuardianPrimary')}
            checked={guardian.isPrimary}
            disabled={guardian.isPrimary}
            onChange={onPrimary}
          />
          <Switch
            label={t('studentGuardianEmergency')}
            checked={guardian.isEmergencyContact}
            onChange={onEmergency}
          />
          {onRemove ? (
            <Button variant="tertiary" size="sm" className="ml-auto" onClick={onRemove}>
              {t('studentRemoveGuardian', { number })}
            </Button>
          ) : null}
        </div>
      </div>
    </fieldset>
  );
}
