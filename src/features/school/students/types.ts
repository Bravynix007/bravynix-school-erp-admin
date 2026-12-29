/** Where a student sits: the section they were last placed in, or the one of the year asked for (STU-01). */
export interface Placement {
  academicYearId: string;
  classId: string;
  sectionId: string;
  rollNumber: string;
}

/** One row of the students list (STU-01, API design 9.6). */
export interface StudentSummary {
  id: string;
  institutionId: string;
  admissionNo: string | null;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  placement: Placement;
  /** The guardians' access to this child is blocked (STU-06). */
  isBlocked: boolean;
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

/** What the list is narrowed to; '' for no narrowing. */
export interface StudentFilter {
  academicYearId: string;
  classId: string;
  sectionId: string;
}
