import type { PersonRecord } from '../person-values';

/** One row of the staff list (STF-01). */
export interface StaffSummary {
  id: string;
  homeInstitutionId: string;
  employeeCode: string | null;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  designationId: string | null;
  classCategoryId: string;
  /** Their access as staff of this Society is blocked (STF-06). */
  isBlocked: boolean;
}

export interface Education {
  degree: string;
  qualification: string | null;
  specialization: string | null;
  institutionName: string | null;
  yearOfPassing: number | null;
}

export interface EmergencyContact {
  contactName: string;
  relation: string | null;
  phone: { countryCode: string; number: string };
  alternateNumber: string | null;
  isPrimary: boolean;
}

export interface ClassTeacher {
  academicYearId: string;
  sectionId: string;
}

/** One staff member as STF-03 shows them; a teacher reading their own gets the same without the Aadhaar number. */
export interface StaffMember extends StaffSummary, PersonRecord {
  /** The login. */
  person: { id: string; email: string };
  mobile: { countryCode: string; number: string };
  /** A day, `YYYY-MM-DD`. */
  joiningDate: string | null;
  resignationDate: string | null;
  /** One of `EMPLOYMENT_TYPES`. */
  employmentType: number | null;
  /** Absent for a teacher reading their own record. */
  aadhaarMasked?: string | null;
  educations: Education[];
  emergencyContacts: EmergencyContact[];
  /** The subjects they can teach (STF-08). */
  subjectIds: string[];
  /** The Institutions they may see besides the home one (STF-10). */
  institutionIds: string[];
  /** The section they lead in each academic year, one at most for each year (STF-09). */
  classTeachers: ClassTeacher[];
  /** 1 active, 0 deactivated. */
  status: number;
  version: number;
}

/** A file kept with a staff member's record (STF-14). */
export interface StaffDocument {
  id: string;
  title: string;
  file: { id: string; contentType: string; sizeBytes: number; fileName: string | null };
  /** An instant. */
  createdAt: string;
}

/** ASG-01 and ASG-02: a subject a teacher takes in a section, in one academic year. */
export interface TeachingAssignment {
  id: string;
  academicYearId: string;
  section: { id: string; className: string; displayName: string };
  subject: { id: string; name: string };
}

/** The body of ASG-02. */
export interface NewTeaching {
  staffMemberId: string;
  academicYearId: string;
  sectionId: string;
  subjectId: string;
}
