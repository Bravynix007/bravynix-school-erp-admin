import type { Institution, InstitutionChange, InstitutionProfile, NewInstitution } from './types';

/** The Institution form as typed: strings, empty where nothing is given. */
export interface InstitutionValues {
  name: string;
  code: string;
  place: string;
  boardCode: string;
  affiliationNumber: string;
  gstin: string;
  email: string;
  phoneCountryCode: string;
  phoneNumber: string;
  telephone: string;
  line1: string;
  line2: string;
  pincode: string;
  /** `undefined` until one is chosen on a new Institution, which then starts in the only country there is. */
  countryId: string | null | undefined;
  stateId: string | null;
  cityId: string | null;
  classesOffered: string[];
}

/** India, which a new phone number starts with. */
const DIAL_CODE = '91';

export function valuesOf(institution?: Institution): InstitutionValues {
  const address = institution?.address;
  return {
    name: institution?.name ?? '',
    code: institution?.code ?? '',
    place: institution?.place ?? '',
    boardCode: institution?.boardCode?.toString() ?? '',
    affiliationNumber: institution?.affiliationNumber ?? '',
    gstin: institution?.gstin ?? '',
    email: institution?.email ?? '',
    phoneCountryCode: institution?.phone?.countryCode ?? DIAL_CODE,
    phoneNumber: institution?.phone?.number ?? '',
    telephone: institution?.telephone ?? '',
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    pincode: address?.pincode ?? '',
    countryId: institution ? (address?.countryId ?? null) : undefined,
    stateId: address?.stateId ?? null,
    cityId: address?.cityId ?? null,
    classesOffered: institution?.classesOffered.map((category) => category.id) ?? [],
  };
}

const text = (typed: string) => typed.trim() || null;

/** What the form holds, as the API names it, with `null` for what was left empty. */
function profileOf(values: InstitutionValues): InstitutionProfile {
  // People type a number with spaces, and its code with a plus. A code alone is no number.
  const number = values.phoneNumber.replace(/\s/g, '');
  return {
    name: values.name.trim(),
    classesOffered: values.classesOffered,
    place: text(values.place),
    boardCode: values.boardCode ? Number(values.boardCode) : null,
    affiliationNumber: text(values.affiliationNumber),
    gstin: text(values.gstin)?.toUpperCase() ?? null,
    email: text(values.email),
    telephone: text(values.telephone),
    phone: number ? { countryCode: values.phoneCountryCode.replace(/[\s+]/g, ''), number } : null,
    address: {
      line1: values.line1.trim(),
      line2: text(values.line2),
      pincode: text(values.pincode),
      countryId: values.countryId ?? null,
      stateId: values.stateId,
      cityId: values.cityId,
    },
  };
}

const set = <T extends object>(fields: T): T =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) as T;

/** INS-02: what is set is sent; what is empty is left out. */
export function newInstitution(values: InstitutionValues): NewInstitution {
  const profile = profileOf(values);
  return { ...set(profile), address: set(profile.address), code: values.code.trim() };
}

/** INS-04: every field the form holds, so that emptying one clears it. */
export function institutionChange(values: InstitutionValues, version: number): InstitutionChange {
  return { ...profileOf(values), version };
}
