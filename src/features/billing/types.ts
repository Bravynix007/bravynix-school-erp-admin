import type { Actor, Stamped } from '@/lib/api/envelope';

/** One rate of an Institution (PLT-22, PLT-23; API design 10.22). */
export interface PriceRate {
  id: string;
  institutionId: string;
  /** Rupees per student, an exact decimal string with two decimals. */
  ratePerStudentAmount: string;
  /** The first day the rate applies, `YYYY-MM-DD`. */
  effectiveFromDate: string;
  note: string | null;
  /** The rate that applies today; at most one row is. */
  inForce: boolean;
  createdAt: string;
  createdBy: Actor;
}

/** The body of PLT-23. */
export interface SetRateBody {
  ratePerStudentAmount: string;
  effectiveFromDate: string;
  note?: string;
}

/** 0 Cancelled, 1 Due, 2 Paid (PRD 11.4). */
export const DueStatus = { Cancelled: 0, Due: 1, Paid: 2 } as const;

/** 1 Cash, 2 Bank transfer, 3 UPI, 4 Cheque (PRD 11.4). */
export const PAYMENT_MODE_NAMES: Record<number, string> = {
  1: 'Cash',
  2: 'Bank transfer',
  3: 'UPI',
  4: 'Cheque',
};

/** One line of the Dues ledger (PLT-25). */
export interface DueLine {
  id: string;
  invoiceNo: string;
  societyId: string;
  societyName: string;
  institution: { id: string; name: string };
  periodStartDate: string;
  periodEndDate: string;
  totalAmount: string;
  dueStatus: number;
  dueDate: string | null;
  paidDate: string | null;
}

/** The proof that a due was paid (PLT-27): a picture or a PDF, BravyNix's own until it is shown to the school. */
export interface DueProof {
  contentType: string;
  sizeBytes: number;
  attachedAt: string;
  attachedBy: Actor;
  /** Whether the Society's Owners can open it (PLT-73). */
  showToSchool: boolean;
}

/** The receipt of a Paid due. */
export interface DueReceipt {
  /** When the due was marked paid: the time on the receipt. */
  issuedAt: string;
  /** Set while the receipt is taken back, so the Society's Owners are not given it. */
  withdrawnAt: string | null;
}

/** PLT-67 and PLT-72: five-minute links to a file of a due, one to look at it and one to save it. */
export interface FileLinks {
  previewUrl: string;
  downloadUrl: string;
  contentType: string;
  expiresAt: string;
}

/** One due in full (PLT-26, PLT-27, PLT-28 to PLT-30). */
export interface Due extends DueLine, Stamped {
  studentCountAuto: number;
  studentCount: number;
  studentCountNote: string | null;
  priceRateId: string;
  ratePerStudentAmount: string;
  baseAmount: string;
  adjustmentAmount: string;
  adjustmentNote: string | null;
  paymentMode: number | null;
  paymentReference: string | null;
  cancelledAt: string | null;
  cancelledBy: Actor | null;
  cancelReason: string | null;
  version: number;
  paymentProof: DueProof | null;
  /** Null for a due that is not Paid. */
  receipt: DueReceipt | null;
}

/** PLT-24: what a due for a period starts from. The rate is `null` while none applies yet. */
export interface DueQuote {
  institutionId: string;
  periodStartDate: string;
  periodEndDate: string;
  studentCountAuto: number;
  priceRateId: string | null;
  ratePerStudentAmount: string | null;
  rateEffectiveFromDate: string | null;
  baseAmount: string | null;
}

/** The body of PLT-26. */
export interface RaiseDueBody {
  institutionId: string;
  periodStartDate: string;
  periodEndDate: string;
  studentCount: number;
  studentCountNote?: string;
  adjustmentAmount?: string;
  adjustmentNote?: string;
  dueDate?: string;
}

/** The body of PLT-28: the version read, and only the fields that changed. A note or the due date set to `null` is cleared. */
export interface EditDueBody {
  version: number;
  periodStartDate?: string;
  periodEndDate?: string;
  studentCount?: number;
  studentCountNote?: string | null;
  adjustmentAmount?: string;
  adjustmentNote?: string | null;
  dueDate?: string | null;
}

/** How a due was paid: the body of PLT-70, where a reference left out is removed. */
export interface PaymentBody {
  version: number;
  paidDate: string;
  paymentMode: number;
  paymentReference?: string;
}

/** The body of PLT-29. */
export interface PayDueBody extends PaymentBody {
  /** A Ready file of purpose 15 (FIL-01), uploaded for the due's Institution. */
  proofFileId?: string;
  /** Sent only with a proof, and only when the Society's Owners are to see it. */
  showProofToSchool?: boolean;
}

/** The body of PLT-30. */
export interface CancelDueBody {
  version: number;
  reason: string;
}

/** The contact details a BravyNix receipt prints (PLT-74, API design 10.22c). */
export interface ReceiptContacts {
  email: string;
  /** Null prints no number. */
  phone: string | null;
  /** Null prints no address. */
  address: string | null;
  version: number;
}

/** The body of PLT-75: all three are sent, and null clears one. */
export type SetReceiptContactsBody = ReceiptContacts;
