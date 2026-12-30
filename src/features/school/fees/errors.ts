import type { ErrorWords } from '../errors';

/** What FEE-01 to FEE-06 can be refused for (API design 10.17, 10.18), in the app's words. */
export const FEE_ERRORS: ErrorWords = {
  FEE_STRUCTURE_EXISTS: 'errorFeeStructureExists',
  DUPLICATE_CATEGORY: 'errorFeeDuplicateCategory',
  FEE_STRUCTURE_IN_USE: 'errorFeeStructureInUse',
  SECTION_NOT_IN_CLASS: 'errorSectionNotInClass',
  INSTALMENT_DATE_OUTSIDE_YEAR: 'errorFeeInstalmentOutsideYear',
  INSTALMENT_DATES_NOT_ASCENDING: 'errorFeeInstalmentsNotAscending',
  WOULD_OVERPAY: 'errorFeeWouldOverpay',
  REFERENCE_INACTIVE: 'errorReferenceInactive',
  CURRENT_YEAR_REQUIRED: 'errorCurrentYearRequired',
  NOT_FOUND: 'errorFeeNotFound',
};

/** A student's fees and their receipts (FEE-07, FEE-15). A teacher is told the page is not theirs (PRD 8.3). */
export const STUDENT_FEE_ERRORS: ErrorWords = {
  FORBIDDEN: 'feesTabNotAuthorized',
  NOT_FOUND: 'errorFeeStudentNotFound',
  FILE_NOT_READY: 'errorFeeReceiptNotReady',
};

/** Recording a payment and cancelling a receipt (API design 10.20, 10.21). */
export const FEE_PAYMENT_ERRORS: ErrorWords = {
  ...STUDENT_FEE_ERRORS,
  AMOUNT_EXCEEDS_BALANCE: 'errorFeeAmountExceedsBalance',
  ACCOUNT_CLOSED: 'errorFeeAccountClosed',
  DATE_IN_FUTURE: 'errorFeeDateInFuture',
  DATE_OUTSIDE_CURRENT_YEAR: 'errorFeeDateBeforeYear',
  INVALID_VALUE: 'errorFeeProofInvalid',
  // The key is kept while a payment may have landed, so the app's "record it again" would be refused for ever.
  IDEMPOTENCY_KEY_REUSED: 'webFeeKeyReused',
  IDEMPOTENCY_KEY_REQUIRED: 'errorFeeKeyRequired',
  IDEMPOTENCY_IN_PROGRESS: 'errorFeePaymentInProgress',
  ALREADY_CANCELLED: 'errorFeeAlreadyCancelled',
};

/** Changing one student's fees (API design 10.19). */
export const FEE_ADJUST_ERRORS: ErrorWords = {
  ...STUDENT_FEE_ERRORS,
  DISCOUNT_EXCEEDS_TOTAL: 'errorFeeDiscountExceedsTotal',
  INSTALMENTS_DONT_ADD_UP: 'errorFeeInstalmentsDontAdd',
  WOULD_OVERPAY: 'errorFeeAccountWouldOverpay',
  REFERENCE_INACTIVE: 'errorFeeYearClosed',
};
