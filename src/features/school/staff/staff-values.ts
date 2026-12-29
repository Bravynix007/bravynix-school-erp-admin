import { formProblems } from '@/lib/api/field-errors';
import type { Translate } from '@/words/words';
import {
  DIAL_CODE,
  personBody,
  personValues,
  required,
  setOnly,
  typedDigits,
  typedPhone,
  typedText,
  type PersonValues,
} from '../person-values';
import type { Education, EmergencyContact, StaffMember } from './types';

/** PRD 7.5: a staff record holds up to 20 education lines and 10 emergency contacts. */
export const MAX_EDUCATIONS = 20;
export const MAX_CONTACTS = 10;

/** One degree as typed. `key` names the row for as long as the form is open. */
export interface EducationValues {
  key: number;
  degree: string;
  qualification: string;
  specialization: string;
  institutionName: string;
  yearOfPassing: string;
}

/** One emergency contact as typed. */
export interface ContactValues {
  key: number;
  contactName: string;
  relation: string;
  countryCode: string;
  number: string;
  alternateNumber: string;
  isPrimary: boolean;
}

/** The staff form as typed. */
export interface StaffValues extends PersonValues {
  /** A photo uploaded for this form; `null` when none. */
  photoFileId: string | null;
  /** The login, asked of a new record alone: STF-13 changes it. */
  email: string;
  employeeCode: string;
  categoryId: string;
  designationId: string;
  employmentType: string;
  joiningDate: string;
  resignationDate: string;
  educations: EducationValues[];
  contacts: ContactValues[];
}

export const newEducation = (key: number, line?: Education): EducationValues => ({
  key,
  degree: line?.degree ?? '',
  qualification: line?.qualification ?? '',
  specialization: line?.specialization ?? '',
  institutionName: line?.institutionName ?? '',
  yearOfPassing: line?.yearOfPassing?.toString() ?? '',
});

export const newContact = (key: number, contact?: EmergencyContact): ContactValues => ({
  key,
  contactName: contact?.contactName ?? '',
  relation: contact?.relation ?? '',
  countryCode: contact?.phone.countryCode ?? DIAL_CODE,
  number: contact?.phone.number ?? '',
  alternateNumber: contact?.alternateNumber ?? '',
  isPrimary: contact?.isPrimary ?? false,
});

/** A blank form, or the one that changes `member`. */
export function staffValues(member?: StaffMember): StaffValues {
  return {
    ...personValues(member),
    photoFileId: null,
    email: member?.person.email ?? '',
    employeeCode: member?.employeeCode ?? '',
    categoryId: member?.classCategoryId ?? '',
    designationId: member?.designationId ?? '',
    employmentType: member?.employmentType?.toString() ?? '',
    joiningDate: member?.joiningDate ?? '',
    resignationDate: member?.resignationDate ?? '',
    educations: (member?.educations ?? []).map((line, index) => newEducation(index, line)),
    contacts: (member?.emergencyContacts ?? []).map((contact, index) => newContact(index, contact)),
  };
}

/** What the form marks as required and has not been given, with what was `found` on the fields themselves. */
export function staffProblems(
  t: Translate,
  values: StaffValues,
  adding: boolean,
  found: Record<string, string> = {},
) {
  return formProblems({
    ...found,
    firstName: required(t, values.firstName),
    email: adding && required(t, values.email),
    'mobile.number': required(t, values.mobileNumber),
    classCategoryId: required(t, values.categoryId),
    ...Object.fromEntries(
      values.educations.map((line, index) => [`educations[${index}].degree`, required(t, line.degree)]),
    ),
    ...Object.fromEntries(
      values.contacts.flatMap((contact, index) => [
        [`emergencyContacts[${index}].contactName`, required(t, contact.contactName)],
        [`emergencyContacts[${index}].phone.number`, required(t, contact.number)],
      ]),
    ),
  });
}

const educationBody = (line: EducationValues) => ({
  degree: line.degree.trim(),
  ...setOnly({
    qualification: typedText(line.qualification),
    specialization: typedText(line.specialization),
    institutionName: typedText(line.institutionName),
    yearOfPassing: line.yearOfPassing ? Number(line.yearOfPassing) : null,
  }),
});

const contactBody = (contact: ContactValues) => ({
  contactName: contact.contactName.trim(),
  phone: typedPhone(contact.countryCode, contact.number),
  isPrimary: contact.isPrimary,
  ...setOnly({
    relation: typedText(contact.relation),
    alternateNumber: typedDigits(contact.alternateNumber),
  }),
});

/** The fields a write sends of the record, with `null` for what was left empty; the two lists go whole. */
const recordBody = (values: StaffValues) => ({
  ...personBody(values),
  employeeCode: typedText(values.employeeCode),
  classCategoryId: values.categoryId,
  designationId: values.designationId || null,
  employmentType: values.employmentType ? Number(values.employmentType) : null,
  joiningDate: values.joiningDate || null,
  resignationDate: values.resignationDate || null,
  educations: values.educations.map(educationBody),
  emergencyContacts: values.contacts.map(contactBody),
});

/** STF-02: what is set is sent; what is empty is left out. */
export function newStaff(values: StaffValues, institutionId: string) {
  const { address, ...own } = recordBody(values);
  const place = setOnly(address);
  return {
    homeInstitutionId: institutionId,
    email: values.email.trim(),
    ...setOnly({ ...own, photoFileId: values.photoFileId }),
    ...(Object.keys(place).length > 0 ? { address: place } : {}),
  };
}

/**
 * STF-04: every field of the record, so that emptying one clears it; the photo only when a new one was sent, and never
 * the login.
 */
export function staffChange(values: StaffValues, version: number) {
  return {
    ...recordBody(values),
    ...(values.photoFileId ? { photoFileId: values.photoFileId } : {}),
    version,
  };
}

export type NewStaff = ReturnType<typeof newStaff>;
export type StaffChange = ReturnType<typeof staffChange>;
