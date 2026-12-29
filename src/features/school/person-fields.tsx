'use client';

import { DateField } from '@/components/ui/date-field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { addDays, todayIst } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { PlaceFields, type Place, type PlaceErrors } from './masters/place-fields';
import { BLOOD_GROUPS, GENDERS, genderName } from './person-names';
import type { PersonText } from './person-values';

/** What binds one field of a form to what is typed and what was refused. */
export interface Bound {
  value: string;
  error: string | undefined;
  onChange: (event: { target: { value: string } }) => void;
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
}: {
  countryCode: Bound;
  number: Bound;
  alternate: Bound;
}) {
  const t = useWords();
  return (
    <>
      <TextField label={t('phoneCountryCode')} inputMode="numeric" prefix="+" {...countryCode} />
      <TextField label={t('personMobile')} type="tel" requiredMark {...number} />
      <TextField label={t('personAlternateNumber')} type="tel" {...alternate} />
    </>
  );
}

/** The address lines, the country, state and city, and the pincode. */
export function AddressFields({
  field,
  place,
  onPlace,
  errors,
}: {
  field: (key: PersonText, name?: string) => Bound;
  place: Place;
  onPlace: (next: Place, changed: keyof Place) => void;
  errors: PlaceErrors;
}) {
  const t = useWords();
  return (
    <>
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
      <PlaceFields value={place} onChange={onPlace} errors={errors} />
      <TextField
        label={t('addressPincode')}
        inputMode="numeric"
        autoComplete="off"
        inputClassName="font-mono"
        {...field('pincode', 'address.pincode')}
      />
    </>
  );
}
