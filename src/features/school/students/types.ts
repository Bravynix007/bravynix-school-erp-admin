/** Where a student sits: the section they were last placed in, or the one of the year asked for (STU-01). */
export interface Placement {
  academicYearId: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
  /** The first day of this placement, `YYYY-MM-DD`. */
  startDate: string;
}

/**
 * One row of the students list (STU-01, API design 9.6). A teacher's view of it leaves out the Admission ID and
 * whether access is blocked (API design 6.4 D7).
 */
export interface StudentSummary {
  id: string;
  institutionId: string;
  admissionNo?: string | null;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  placement: Placement;
  /** The guardians' access to this child is blocked (STU-06). */
  isBlocked?: boolean;
}

export interface Phone {
  countryCode: string;
  number: string;
}

export interface Guardian {
  id: string;
  firstName: string;
  lastName: string | null;
  /** 1 Father, 2 Mother, 3 Guardian, 4 Grandparent, 5 Sibling, 6 Other. */
  relation: number;
  phone: Phone;
  alternatePhone: string | null;
  email: string | null;
  occupation: string | null;
  isPrimary: boolean;
  isEmergencyContact: boolean;
  /** Sent back with a change (GDN-03). */
  version: number;
}

/** One student as an Owner or Admin sees them (STU-03). */
export interface Student {
  id: string;
  institutionId: string;
  admissionNo: string | null;
  firstName: string;
  lastName: string | null;
  /** 1 Male, 2 Female, 3 Other. */
  gender: number | null;
  dateOfBirth: string | null;
  bloodGroup: string | null;
  nationality: string | null;
  photoFileId: string | null;
  admissionDate: string | null;
  contactEmail: string | null;
  mobile: Phone | null;
  alternateNumber: string | null;
  address: {
    line1: string | null;
    line2: string | null;
    countryId: string | null;
    stateId: string | null;
    cityId: string | null;
    pincode: string | null;
  };
  placement: Placement | null;
  guardians: Guardian[];
  identity: { aadhaarMasked: string | null; birthCertificateNumber: string | null };
  isBlocked: boolean;
  /** 1 active, 0 deactivated. */
  status: number;
  version: number;
}

/** A student as STU-03 shows them to a teacher: who they are and where they sit (API design 6.4 D7). */
export interface ClassroomStudent {
  id: string;
  institutionId: string;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  gender: number | null;
  dateOfBirth: string | null;
  bloodGroup: string | null;
  placement: Pick<Placement, 'academicYearId' | 'classId' | 'sectionId' | 'rollNumber'>;
}

/** STU-05: why a student is deactivated: 1 left, 2 added by mistake, 3 another reason. */
export type LeavingReason = 1 | 2 | 3;

/** STU-08: what changes of where a student sits in their class, and from which day; today when none. */
export interface Move {
  sectionId?: string;
  rollNumber?: string;
  effectiveDate?: string;
}

/** STU-12: the class and section a student belongs in for the whole year, and a new roll number if it changes. */
export interface ClassCorrection {
  classId: string;
  sectionId: string;
  rollNumber?: string;
}

/** Where a promotion goes (API design 10.7): all three, or all three `null` to complete the final class. */
export interface PromotionTarget {
  toAcademicYearId: string | null;
  toClassId: string | null;
  toSectionId: string | null;
}

/** STU-09: one student, with a new roll number when theirs changes. */
export interface Promotion extends PromotionTarget {
  rollNumber?: string;
}

/** PRM-01: the students of a class, or of one section of it (`null` is every section). */
export interface ClassPromotion extends PromotionTarget {
  institutionId: string;
  fromAcademicYearId: string;
  fromClassId: string;
  fromSectionId: string | null;
  keepRollNumbers: boolean;
}

/** What a promotion did: how many moved on, and why each one left where they were was. */
export interface PromotionResult {
  promotedCount: number;
  skipped: { studentId: string; reason: 'NOT_IN_SOURCE' | 'ALREADY_ENROLLED' }[];
}

/** STU-10: one identity number set, or cleared with `null`. */
export type IdentityChange = { aadhaarNumber: string | null } | { birthCertificateNumber: string | null };

/** What the list is narrowed to; '' for no narrowing. */
export interface StudentFilter {
  academicYearId: string;
  classId: string;
  sectionId: string;
}
