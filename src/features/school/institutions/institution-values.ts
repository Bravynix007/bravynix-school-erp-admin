import { DIAL_CODE, setOnly, typedPhone, typedText } from '../person-values';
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

/** What the form holds, as the API names it, with `null` for what was left empty. */
function profileOf(values: InstitutionValues): InstitutionProfile {
  const phone = typedPhone(values.phoneCountryCode, values.phoneNumber);
  return {
    name: values.name.trim(),
    classesOffered: values.classesOffered,
    place: typedText(values.place),
    boardCode: values.boardCode ? Number(values.boardCode) : null,
    affiliationNumber: typedText(values.affiliationNumber),
    gstin: typedText(values.gstin)?.toUpperCase() ?? null,
    email: typedText(values.email),
    telephone: typedText(values.telephone),
    // A code alone is no number.
    phone: phone.number ? phone : null,
    address: {
      line1: values.line1.trim(),
      line2: typedText(values.line2),
      pincode: typedText(values.pincode),
      countryId: values.countryId ?? null,
      stateId: values.stateId,
      cityId: values.cityId,
    },
  };
}

/** INS-02: what is set is sent; what is empty is left out. */
export function newInstitution(values: InstitutionValues): NewInstitution {
  const profile = profileOf(values);
  return { ...setOnly(profile), address: setOnly(profile.address), code: values.code.trim() };
}

/** INS-04: every field the form holds, so that emptying one clears it. */
export function institutionChange(values: InstitutionValues, version: number): InstitutionChange {
  return { ...profileOf(values), version };
}
