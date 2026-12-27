import type { Stamped } from '@/lib/api/envelope';
import type { Phone } from '@/features/societies/types';

/** Active students, and active teachers and staff (API design 10.4n). */
export interface HeadCounts {
  activeStudents: number;
  activeStaff: number;
}

/** One row of PLT-19 (API design 10.4c). */
export interface InstitutionSummary extends Stamped, HeadCounts {
  societyId: string;
  societyName: string;
  /** 1 active, 0 deactivated. The Institution keeps its own status when its Society is deactivated. */
  societyStatus: number;
  code: string;
  name: string;
  /** The public address of the logo, or `null` while there is none (API design 10.4g). */
  logoUrl: string | null;
  place: string | null;
  boardCode: number | null;
  /** 1 active, 0 deactivated. */
  status: number;
  blockedSections: ('staff' | 'students')[];
}

/** PLT-45: one Institution of any Society, as Super Admin reads it (API design 10.4c). */
export interface InstitutionDetail extends Stamped, HeadCounts {
  societyId: string;
  societyName: string;
  /** 1 active, 0 deactivated. The Institution keeps its own status when its Society is deactivated. */
  societyStatus: number;
  code: string;
  name: string;
  /** The public address of the logo, or `null` while there is none (API design 10.4g). */
  logoUrl: string | null;
  place: string | null;
  boardCode: number | null;
  affiliationNumber: string | null;
  gstin: string | null;
  email: string | null;
  phone: Phone | null;
  telephone: string | null;
  address: { line1: string; line2: string | null; pincode: string | null };
  location: { latitude: number; longitude: number } | null;
  /** 1 active, 0 deactivated. */
  status: number;
  version: number;
  blockedSections: ('staff' | 'students')[];
  /** The file the logo is, which its Owners or Admins set in the app (INS-11); `null` when there is none. */
  logoFileId: string | null;
}
