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
import type { Student } from './types';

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
    ...Object.fromEntries(
      values.guardians.flatMap((guardian, index) => [
        [`guardians[${index}].firstName`, required(t, guardian.firstName)],
        [`guardians[${index}].relation`, required(t, guardian.relation)],
        [`guardians[${index}].phone.number`, required(t, guardian.number)],
      ]),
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

const guardianBody = (guardian: GuardianValues) => ({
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
