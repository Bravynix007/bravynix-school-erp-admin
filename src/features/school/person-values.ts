import type { Translate } from '@/words/words';

/** The fields a student and a staff member have alike, as their forms hold them: '' where nothing is given. */
export interface PersonValues {
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  bloodGroup: string;
  nationality: string;
  mobileCountryCode: string;
  mobileNumber: string;
  alternateNumber: string;
  line1: string;
  line2: string;
  pincode: string;
  /** `undefined` until one is chosen on a new record, which then starts in the only country there is. */
  countryId: string | null | undefined;
  stateId: string | null;
  cityId: string | null;
}

/** The fields typed or picked as text. */
export type PersonText = Exclude<keyof PersonValues, 'countryId' | 'stateId' | 'cityId'>;

/** India, which a new phone number starts with. */
export const DIAL_CODE = '91';

/** What a record holds of these, as STU-03 and STF-03 give it. */
export interface PersonRecord {
  firstName: string;
  lastName: string | null;
  gender: number | null;
  dateOfBirth: string | null;
  bloodGroup: string | null;
  nationality: string | null;
  mobile: { countryCode: string; number: string } | null;
  alternateNumber: string | null;
  address: {
    line1: string | null;
    line2: string | null;
    countryId: string | null;
    stateId: string | null;
    cityId: string | null;
    pincode: string | null;
  };
}

export function personValues(person?: PersonRecord): PersonValues {
  const address = person?.address;
  return {
    firstName: person?.firstName ?? '',
    lastName: person?.lastName ?? '',
    gender: person?.gender?.toString() ?? '',
    dateOfBirth: person?.dateOfBirth ?? '',
    bloodGroup: person?.bloodGroup ?? '',
    nationality: person?.nationality ?? '',
    mobileCountryCode: person?.mobile?.countryCode ?? DIAL_CODE,
    mobileNumber: person?.mobile?.number ?? '',
    alternateNumber: person?.alternateNumber ?? '',
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    pincode: address?.pincode ?? '',
    countryId: person ? (address?.countryId ?? null) : undefined,
    stateId: address?.stateId ?? null,
    cityId: address?.cityId ?? null,
  };
}

/** Text without the spaces around it; `null` when nothing is left. */
export const typedText = (value: string) => value.trim() || null;

/** A number typed with spaces or hyphens between its digits, as people write them. */
export const typedDigits = (value: string) => typedText(value.replace(/[\s-]/g, ''));

/** A phone as the API takes it: people type a number with spaces, and its code with a plus. */
export const typedPhone = (countryCode: string, number: string) => ({
  countryCode: countryCode.replace(/[\s+]/g, ''),
  number: number.replace(/\s/g, ''),
});

/** The fields every write of a person sends, with `null` for what was left empty. */
export function personBody(values: PersonValues) {
  return {
    firstName: values.firstName.trim(),
    lastName: typedText(values.lastName),
    gender: values.gender ? Number(values.gender) : null,
    dateOfBirth: values.dateOfBirth || null,
    bloodGroup: values.bloodGroup || null,
    nationality: typedText(values.nationality),
    mobile: typedPhone(values.mobileCountryCode, values.mobileNumber),
    alternateNumber: typedDigits(values.alternateNumber),
    address: {
      line1: typedText(values.line1),
      line2: typedText(values.line2),
      pincode: typedText(values.pincode),
      countryId: values.countryId ?? null,
      stateId: values.stateId,
      cityId: values.cityId,
    },
  };
}

/** `fields` without what was left empty, for a new record. */
export const setOnly = <T extends object>(fields: T): T =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) as T;

/** The problem of a field the form marks as required, when `value` is nothing but spaces. */
export const required = (t: Translate, value: string) => value.trim() === '' && t('errorFieldRequired');

/** The twelve digits of what was typed as an Aadhaar number, or `null`. The server checks the check digit. */
export function aadhaarDigits(typed: string): string | null {
  const digits = typed.replace(/[\s-]/g, '');
  return /^[2-9]\d{11}$/.test(digits) ? digits : null;
}
