'use client';

import { DateField } from '@/components/ui/date-field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { addDays, todayIst } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { FormSection } from './form-section';
import { PlaceFields, type Place } from './masters/place-fields';
import { BLOOD_GROUPS, GENDERS, genderName } from './person-names';
import type { PersonText } from './person-values';

/** What binds one field of a form to what is typed and what was refused. */
export interface Bound {
  value: string;
  error: string | undefined;
  onChange: (event: { target: { value: string } }) => void;
}

/** Binds a form's text fields to its values; `name` is what the API calls a field, where it differs. */
export function boundFields<V extends object>(
  values: V,
  change: (patch: Partial<V>, name: string) => void,
  errorOf: (name: string) => string | undefined,
) {
  return (key: keyof V & string, name: string = key): Bound => ({
    value: values[key] as string,
    error: errorOf(name),
    onChange: (event) => change({ [key]: event.target.value } as Partial<V>, name),
  });
}

/** The name, gender, date of birth, blood group and nationality, as the forms of students and staff show them. */
export function PersonalFields({ field }: { field: (key: PersonText, name?: string) => Bound }) {
  const t = useWords();
  return (
    <>
      <TextField label={t('personFirstName')} requiredMark {...field('firstName')} />
      <TextField label={t('personLastName')} {...field('lastName')} />
      <Select
        label={t('personGender')}
        placeholder={t('choiceNone')}
        options={GENDERS.map((code) => ({ value: String(code), label: genderName(t, code)! }))}
        {...field('gender')}
      />
      <DateField
        label={t('personDateOfBirth')}
        name="dateOfBirth"
        min="1900-01-01"
        max={addDays(todayIst(), -1)}
        {...field('dateOfBirth')}
      />
      <Select
        label={t('personBloodGroup')}
        placeholder={t('choiceNone')}
        options={BLOOD_GROUPS.map((group) => ({ value: group, label: group }))}
        {...field('bloodGroup')}
      />
      <TextField label={t('personNationality')} {...field('nationality')} />
    </>
  );
}

/** The country code, the mobile number and the alternate number, of a person or a guardian. */
export function PhoneFields({
  countryCode,
  number,
  alternate,
  numberLabel,
}: {
  countryCode: Bound;
  number: Bound;
  alternate: Bound;
  /** Where the number is not called "Mobile". */
  numberLabel?: string;
}) {
  const t = useWords();
  return (
    <>
      <TextField label={t('phoneCountryCode')} inputMode="numeric" prefix="+" {...countryCode} />
      <TextField label={numberLabel ?? t('personMobile')} type="tel" requiredMark {...number} />
      <TextField label={t('personAlternateNumber')} type="tel" {...alternate} />
    </>
  );
}

/** The address of a person: its lines, the country, state and city, and the pincode. */
export function AddressSection({
  field,
  place,
  onPlace,
  errorOf,
}: {
  field: (key: PersonText, name?: string) => Bound;
  place: Place;
  /** `name` is what the API calls the part that changed. */
  onPlace: (next: Place, name: string) => void;
  errorOf: (name: string) => string | undefined;
}) {
  const t = useWords();
  return (
    <FormSection title={t('personFormAddress')}>
      <TextField
        label={t('addressLine1')}
        className="sm:col-span-2"
        autoComplete="off"
        {...field('line1', 'address.line1')}
      />
      <TextField
        label={t('addressLine2')}
        className="sm:col-span-2"
        autoComplete="off"
        {...field('line2', 'address.line2')}
      />
      <PlaceFields
        value={place}
        onChange={(next, changed) => onPlace(next, `address.${changed}`)}
        errors={{
          countryId: errorOf('address.countryId'),
          stateId: errorOf('address.stateId'),
          cityId: errorOf('address.cityId'),
        }}
      />
      <TextField
        label={t('addressPincode')}
        inputMode="numeric"
        autoComplete="off"
        inputClassName="font-mono"
        {...field('pincode', 'address.pincode')}
      />
    </FormSection>
  );
}
