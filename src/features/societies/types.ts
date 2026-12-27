import type { HeadCounts } from '@/features/institutions/types';
import type { Stamped } from '@/lib/api/envelope';

/** Where a Society's deletion stands (PRD 9.10): none, waiting its 30 days, being deleted, or a tombstone. */
export const DeletionStatus = { None: 0, Scheduled: 1, Deleting: 2, Deleted: 3 } as const;

export interface Phone {
  countryCode: string;
  number: string;
}

export interface Address {
  line1: string | null;
  line2: string | null;
  pincode: string | null;
}

/** One row of PLT-02 (API design 10.4b), with the people of its active Institutions. */
export interface SocietySummary extends Stamped, HeadCounts {
  code: string;
  name: string;
  /** The public address of the logo, or `null` while there is none (API design 10.4g). */
  logoUrl: string | null;
  /** 1 active, 0 deactivated. */
  status: number;
  /** A `DeletionStatus`. */
  deletionStatus: number;
  institutionCount: number;
  /** The Society's Owners are blocked (API design 10.4e). */
  blocked: boolean;
}

/** The Society resource of PLT-03, PLT-04 and PLT-05. */
export interface Society extends Stamped {
  code: string;
  name: string;
  /** The public address of the logo, or `null` while there is none (API design 10.4g). */
  logoUrl: string | null;
  description: string | null;
  email: string | null;
  phone: Phone | null;
  website: string | null;
  foundedDate: string | null;
  address: Address;
  status: number;
  /** A `DeletionStatus`; while it is not `None` the Society stays deactivated. */
  deletionStatus: number;
  /** When its data was deleted; `null` until then. */
  deletedAt: string | null;
  institutionCount: number;
  version: number;
  /** `['owners']` while the Society's Owners are blocked. */
  blockedSections: 'owners'[];
  /** The file the logo is (PLT-48); `null` when there is none. */
  logoFileId: string | null;
}

/** PLT-04: the totals are of the active Institutions; each Institution carries its own. */
export interface SocietyDetail extends Society, HeadCounts {
  institutions: ({
    id: string;
    code: string;
    name: string;
    status: number;
    blockedSections: ('staff' | 'students')[];
  } & HeadCounts)[];
  owners: { id: string; displayName: string; email: string; accountStatus: number }[];
}

export interface NewOwner {
  email: string;
  firstName?: string;
  lastName?: string;
}

/** The body of PLT-03; an empty optional field is left out. */
export interface CreateSocietyBody {
  name: string;
  code: string;
  description?: string;
  email?: string;
  phone?: Phone;
  website?: string;
  foundedDate?: string;
  address?: { line1: string; line2?: string; pincode?: string };
  owners: NewOwner[];
}

/** The body of PLT-05: `null` clears an optional field. */
export interface UpdateSocietyBody {
  version: number;
  name?: string;
  description?: string | null;
  email?: string | null;
  phone?: Phone | null;
  website?: string | null;
  foundedDate?: string | null;
  address?: { line1: string; line2?: string; pincode?: string } | null;
}

/** What one school holds, as PLT-61 counts it (API design 10.4m). */
export interface DeletionSchool {
  id: string;
  name: string;
  code: string;
  students: number;
  staff: number;
  guardians: number;
  files: number;
  fileBytes: number;
  latestExport: { id: string; finishedAt: string } | null;
}

/** PLT-61: what a deletion would remove, and whose logins would stay. */
export interface DeletionPreview {
  institutions: DeletionSchool[];
  peopleRemoved: number;
  peopleKept: { id: string; displayName: string; reason: 'platform_admin' | 'other_society' }[];
}

/** PLT-64: where a deletion stands. `progress` is null until it starts. */
export interface DeletionState {
  deletionStatus: number;
  deletionDueAt: string | null;
  scheduledBy: { id: string; displayName: string } | null;
  scheduledAt: string | null;
  startedAt: string | null;
  deletedAt: string | null;
  progress: { step: string | null; stepsDone: number; stepsTotal: number } | null;
}

/** The body of PLT-62. */
export interface ScheduleDeletionBody {
  confirmName: string;
  totpCode: string;
  skippedExports?: { institutionId: string; reason: string }[];
  version: number;
}
