'use client';

import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TextField } from '@/components/ui/text-field';
import { useWords } from '@/words/words';
import { FormRow } from '../form-row';
import { PhoneFields, type Bound } from '../person-fields';
import { RELATION_CODES, relationName } from '../person-names';
import type { GuardianValues } from './student-values';

/** The text fields of a guardian. */
type GuardianText = Exclude<keyof GuardianValues, 'key' | 'isPrimary' | 'isEmergencyContact'>;

/** The fields of one guardian. */
export function GuardianInputs({
  guardian,
  field,
  primaryFixed,
  onPrimary,
  onEmergency,
}: {
  guardian: GuardianValues;
  /** `name` is what the API calls the field, where it differs. */
  field: (key: GuardianText, name?: string) => Bound;
  /** The primary mark cannot be changed here: it is taken from a guardian by giving it to another. */
  primaryFixed: boolean;
  onPrimary: (value: boolean) => void;
  onEmergency: (value: boolean) => void;
}) {
  const t = useWords();
  return (
    <>
      <TextField label={t('personFirstName')} requiredMark {...field('firstName')} />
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
        requiredMark={guardian.isPrimary}
        hint={t('studentGuardianEmailHelper')}
        {...field('email')}
      />
      <TextField label={t('studentGuardianOccupation')} {...field('occupation')} />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:col-span-2">
        <Switch
          label={t('studentGuardianPrimary')}
          checked={guardian.isPrimary}
          disabled={primaryFixed}
          onChange={onPrimary}
        />
        <Switch
          label={t('studentGuardianEmergency')}
          checked={guardian.isEmergencyContact}
          onChange={onEmergency}
        />
      </div>
    </>
  );
}

/** One guardian of a new student: a row of the form. */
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
  field: (key: GuardianText, name?: string) => Bound;
  onPrimary: () => void;
  onEmergency: (value: boolean) => void;
  /** Absent for the only one there is. */
  onRemove?: () => void;
  /** A row just added gets the keyboard. */
  takeFocus: boolean;
}) {
  const t = useWords();
  return (
    <FormRow title={t('studentGuardianRow', { number })} takeFocus={takeFocus}>
      <GuardianInputs
        guardian={guardian}
        field={field}
        // Exactly one guardian is primary: another is chosen to take the mark, so it is never switched off.
        primaryFixed={guardian.isPrimary}
        onPrimary={onPrimary}
        onEmergency={onEmergency}
      />
      {onRemove ? (
        <div className="flex justify-end sm:col-span-2">
          <Button variant="tertiary" size="sm" onClick={onRemove}>
            {t('studentRemoveGuardian', { number })}
          </Button>
        </div>
      ) : null}
    </FormRow>
  );
}
