/** 1 the whole class, 2 one section of it (API design 10.17). */
export const APPLY_TO = { wholeClass: 1, wholeSection: 2 } as const;
export type ApplyTo = (typeof APPLY_TO)[keyof typeof APPLY_TO];

/** One category of a fees structure; money is a decimal string. */
export interface FeeCategory {
  id: string;
  categoryName: string;
  amount: string;
  discountAmount: string;
  displayOrder: number;
}

/** A category as it is sent: one the structure already has keeps its `id`. */
export type NewFeeCategory = Omit<FeeCategory, 'id'> & { id?: string };

export interface InstalmentDate {
  instalmentNo: number;
  /** `YYYY-MM-DD`. */
  dueDate: string;
}

/** A fees structure as FEE-01 to FEE-04 answer it. */
export interface FeeStructure {
  id: string;
  institutionId: string;
  academicYearId: string;
  classId: string;
  sectionId: string | null;
  applyTo: ApplyTo;
  /** The categories less their discounts. */
  totalAmount: string;
  categories: FeeCategory[];
  instalments: InstalmentDate[];
  version: number;
}

/** FEE-02's body; a section is sent only for a structure of one section. */
export interface NewFeeStructure {
  institutionId: string;
  academicYearId: string;
  classId: string;
  applyTo: ApplyTo;
  sectionId?: string;
  categories: NewFeeCategory[];
  instalments: InstalmentDate[];
}

/** FEE-04's body: both lists whole, and the version that was read. */
export interface FeeStructureChange {
  version: number;
  categories: NewFeeCategory[];
  instalments: InstalmentDate[];
  /** Sent once the person has been told that students have paid under the structure. */
  confirmAffectsPaidAccounts?: true;
}

/** 1 Not paid, 2 Partially paid, 3 Fully paid. */
export const PAYMENT_STATUS = { notPaid: 1, partiallyPaid: 2, fullyPaid: 3 } as const;
export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

/** The tiles over a class or section: every open account of it, not the page. */
export interface FeeSummary {
  studentCount: number;
  totalFeesAmount: string;
  paidAmount: string;
  pendingAmount: string;
  /** Students with something still to pay, one who left included. */
  owingStudentCount: number;
}

/** One student of the FEE-06 list; `account` is null when no structure bills them. */
export interface FeeStudent {
  studentId: string;
  firstName: string;
  lastName: string | null;
  photoFileId: string | null;
  admissionNo: string | null;
  rollNumber: string;
  sectionName: string | null;
  account: {
    paidAmount: string;
    balanceAmount: string;
    paymentStatus: PaymentStatus;
  } | null;
}

/** What a class or section is read by; an empty year is the current one. */
export interface FeeScope {
  institutionId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
}
