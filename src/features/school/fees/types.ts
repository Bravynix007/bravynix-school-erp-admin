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

/** 1 Cash, 2 Bank transfer, 3 UPI, 4 Cheque; 5 Online is for the gateway that comes later (PRD 8.4). */
export type PaymentMode = 1 | 2 | 3 | 4 | 5;

/** Where an instalment stands today, worked out by the server from the date in India. */
export type InstalmentStatus = 'paid' | 'partially_paid' | 'overdue' | 'due' | 'upcoming';

/** One category of the structure with what this student is given off it. */
export interface FeeLine {
  categoryId: string;
  categoryName: string;
  baseAmount: string;
  /** The discount the structure gives everyone. */
  structureDiscountAmount: string;
  /** The discount given to this student alone. */
  studentDiscountAmount: string;
  netAmount: string;
}

export interface FeeInstalment extends InstalmentDate {
  amountDue: string;
  amountPaid: string;
  status: InstalmentStatus;
}

/** One payment with its numbered receipt; a cancelled one stays in the list. */
export interface FeeReceipt {
  id: string;
  receiptNo: string;
  amount: string;
  /** `YYYY-MM-DD`. */
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo: string | null;
  /** 0 cancelled. */
  receiptStatus: 0 | 1;
  /** The PDF has been drawn and can be downloaded. */
  isPdfReady: boolean;
  /** An admin's note and why a receipt was cancelled; a parent is sent neither. */
  note?: string | null;
  cancelReason?: string | null;
}

/** A student's fee account of one academic year (API design 10.19). */
export interface FeeAccount {
  id: string;
  version: number;
  academicYearId: string;
  summary: {
    totalPayableAmount: string;
    paidAmount: string;
    balanceAmount: string;
    paymentStatus: PaymentStatus;
  };
  breakdown: {
    lines: FeeLine[];
    baseAmount: string;
    categoryDiscountAmount: string;
    additionalConcessionAmount: string;
    concessionNote?: string | null;
  };
  instalments: FeeInstalment[];
  receipts: FeeReceipt[];
}

/** A year to choose among on a student's fees, the latest first. */
export interface FeeYear {
  id: string;
  name: string;
  isCurrent: boolean;
}

/** What FEE-07 answers: the year's account (null when no structure bills the student) and the years. */
export interface FeeTab {
  account: FeeAccount | null;
  years: FeeYear[];
}

/** What FEE-12 takes; the amount is the API's two-decimal string. */
export interface NewPayment {
  amount: string;
  paidDate: string;
  paymentMode: PaymentMode;
  referenceNo?: string;
  note?: string;
  proofFileId?: string;
}
