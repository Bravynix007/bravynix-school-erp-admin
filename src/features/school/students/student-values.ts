import { formProblems } from '@/lib/api/field-errors';
import type { Translate } from '@/words/words';
import {
  aadhaarDigits,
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
import type { Guardian, Student } from './types';

/** PRD 7.6: a student has one to five parents or guardians. */
export const MAX_GUARDIANS = 5;

/** One guardian as typed. `key` names the row for as long as the form is open. */
export interface GuardianValues {
  key: number;
  firstName: string;
  lastName: string;
  relation: string;
  countryCode: string;
  number: string;
  alternatePhone: string;
  email: string;
  occupation: string;
  isPrimary: boolean;
  isEmergencyContact: boolean;
}

/** The student form as typed. The placement, the guardians and the numbers are asked of a new student alone. */
export interface StudentValues extends PersonValues {
  /** A photo uploaded for this form; `null` when none. */
  photoFileId: string | null;
  admissionNo: string;
  admissionDate: string;
  contactEmail: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
  aadhaar: string;
  birthCertificate: string;
  guardians: GuardianValues[];
}

export const newGuardian = (key: number, isPrimary = false): GuardianValues => ({
  key,
  firstName: '',
  lastName: '',
  relation: '',
  countryCode: DIAL_CODE,
  number: '',
  alternatePhone: '',
  email: '',
  occupation: '',
  isPrimary,
  isEmergencyContact: false,
});

/** A guardian as the record holds them, to be changed. */
export const guardianValues = (guardian: Guardian): GuardianValues => ({
  key: 0,
  firstName: guardian.firstName,
  lastName: guardian.lastName ?? '',
  relation: String(guardian.relation),
  countryCode: guardian.phone.countryCode,
  number: guardian.phone.number,
  alternatePhone: guardian.alternatePhone ?? '',
  email: guardian.email ?? '',
  occupation: guardian.occupation ?? '',
  isPrimary: guardian.isPrimary,
  isEmergencyContact: guardian.isEmergencyContact,
});

/** What a guardian's fields mark as required and have not been given; `prefix` places them in a larger form. */
export const guardianProblems = (t: Translate, guardian: GuardianValues, prefix = '') => ({
  [`${prefix}firstName`]: required(t, guardian.firstName),
  [`${prefix}relation`]: required(t, guardian.relation),
  [`${prefix}phone.number`]: required(t, guardian.number),
  // The primary guardian signs in for the child, so theirs is the email that must be given.
  [`${prefix}email`]: guardian.isPrimary && required(t, guardian.email),
});

/** A blank form that starts in `academicYearId`, or the one that changes `student`. */
export function studentValues(student?: Student, academicYearId = ''): StudentValues {
  return {
    ...personValues(student),
    photoFileId: null,
    admissionNo: student?.admissionNo ?? '',
    admissionDate: student?.admissionDate ?? '',
    contactEmail: student?.contactEmail ?? '',
    academicYearId,
    classId: '',
    sectionId: '',
    rollNumber: '',
    aadhaar: '',
    birthCertificate: '',
    // Exactly one is primary, so the first row starts as that one.
    guardians: student ? [] : [newGuardian(0, true)],
  };
}

/**
 * What the form marks as required and has not been given, and an Aadhaar number that cannot be one, with what was
 * `found` on the fields themselves.
 */
export function studentProblems(
  t: Translate,
  values: StudentValues,
  adding: boolean,
  found: Record<string, string> = {},
) {
  const own = {
    ...found,
    firstName: required(t, values.firstName),
    'mobile.number': required(t, values.mobileNumber),
  };
  if (!adding) return formProblems(own);
  return formProblems({
    ...own,
    'enrolment.academicYearId': required(t, values.academicYearId),
    'enrolment.classId': required(t, values.classId),
    'enrolment.sectionId': required(t, values.sectionId),
    'enrolment.rollNumber': required(t, values.rollNumber),
    ...Object.assign(
      {},
      ...values.guardians.map((guardian, index) => guardianProblems(t, guardian, `guardians[${index}].`)),
    ),
    'identity.aadhaarNumber':
      values.aadhaar.trim() !== '' && !aadhaarDigits(values.aadhaar) && t('errorAadhaarInvalid'),
  });
}

/** The fields a write sends of the student's own, with `null` for what was left empty. */
const ownBody = (values: StudentValues) => ({
  ...personBody(values),
  admissionNo: typedText(values.admissionNo),
  admissionDate: values.admissionDate || null,
  contactEmail: typedText(values.contactEmail),
});

/** A row of STU-02 and the body of GDN-02: what is empty is left out. */
export const guardianBody = (guardian: GuardianValues) => ({
  firstName: guardian.firstName.trim(),
  relation: Number(guardian.relation),
  phone: typedPhone(guardian.countryCode, guardian.number),
  isPrimary: guardian.isPrimary,
  isEmergencyContact: guardian.isEmergencyContact,
  ...setOnly({
    lastName: typedText(guardian.lastName),
    alternatePhone: typedDigits(guardian.alternatePhone),
    email: typedText(guardian.email),
    occupation: typedText(guardian.occupation),
  }),
});

/**
 * GDN-03: a field left empty is cleared, and the primary mark is sent only to give it, since it is taken from one
 * guardian by giving it to another.
 */
export const guardianChange = (guardian: GuardianValues, version: number) => ({
  version,
  firstName: guardian.firstName.trim(),
  relation: Number(guardian.relation),
  phone: typedPhone(guardian.countryCode, guardian.number),
  ...(guardian.isPrimary ? { isPrimary: true } : {}),
  isEmergencyContact: guardian.isEmergencyContact,
  lastName: typedText(guardian.lastName),
  alternatePhone: typedDigits(guardian.alternatePhone),
  email: typedText(guardian.email),
  occupation: typedText(guardian.occupation),
});

export type NewGuardian = ReturnType<typeof guardianBody>;
export type GuardianChange = ReturnType<typeof guardianChange>;

/** STU-02: what is set is sent; what is empty is left out. */
export function newStudent(values: StudentValues, institutionId: string) {
  const { address, ...own } = ownBody(values);
  const place = setOnly(address);
  const identity = setOnly({
    aadhaarNumber: aadhaarDigits(values.aadhaar),
    birthCertificateNumber: typedText(values.birthCertificate),
  });
  return {
    institutionId,
    ...setOnly({ ...own, photoFileId: values.photoFileId }),
    ...(Object.keys(place).length > 0 ? { address: place } : {}),
    enrolment: {
      academicYearId: values.academicYearId,
      classId: values.classId,
      sectionId: values.sectionId,
      rollNumber: values.rollNumber.trim(),
    },
    guardians: values.guardians.map(guardianBody),
    ...(Object.keys(identity).length > 0 ? { identity } : {}),
  };
}

/** STU-04: every field of the student's own, so that emptying one clears it; the photo only when a new one was sent. */
export function studentChange(values: StudentValues, version: number) {
  return {
    ...ownBody(values),
    ...(values.photoFileId ? { photoFileId: values.photoFileId } : {}),
    version,
  };
}

export type NewStudent = ReturnType<typeof newStudent>;
export type StudentChange = ReturnType<typeof studentChange>;
