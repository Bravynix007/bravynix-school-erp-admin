/** The Institutions of the person's Society as the server sends them (API design 10.4c). */
import type { Phone } from '@/features/societies/types';

/** One row of INS-01. */
export interface InstitutionSummary {
  id: string;
  code: string;
  name: string;
  /** The area or locality, such as "Whitefield". */
  place: string | null;
  boardCode: number | null;
  /** The public address of the logo, or `null` while there is none. */
  logoUrl: string | null;
}

/** One row of INS-08: a staff member who is an Admin of the Institution. */
export interface InstitutionAdmin {
  institutionId: string;
  staffMemberId: string;
}

/** INS-03. */
export interface Institution extends InstitutionSummary {
  version: number;
  affiliationNumber: string | null;
  gstin: string | null;
  email: string | null;
  phone: Phone | null;
  telephone: string | null;
  address: {
    line1: string;
    line2: string | null;
    pincode: string | null;
    countryId: string | null;
    stateId: string | null;
    cityId: string | null;
  };
  /** The class categories it offers, which decide the classes it can create. */
  classesOffered: { id: string; name: string }[];
  logoFileId: string | null;
}

/** What INS-02 and INS-04 take. An update sends `null` for what was left empty, which clears it. */
export interface InstitutionProfile {
  name: string;
  classesOffered: string[];
  place?: string | null;
  boardCode?: number | null;
  affiliationNumber?: string | null;
  gstin?: string | null;
  email?: string | null;
  telephone?: string | null;
  phone?: Phone | null;
  address: {
    line1: string;
    line2?: string | null;
    pincode?: string | null;
    countryId?: string | null;
    stateId?: string | null;
    cityId?: string | null;
  };
}

/** INS-02. */
export type NewInstitution = InstitutionProfile & { code: string };

/** INS-04: the code is never changed. */
export type InstitutionChange = InstitutionProfile & { version: number };
