/**
 * What the operator reads for the codes the due calls can return, beyond the shared copy (API design 10.22, 12).
 * `NOTE_REQUIRED` and `TOTAL_NEGATIVE` also arrive against a field, which then shows its own line; the codes that only
 * ever arrive against a field (`OUT_OF_RANGE`, `INVALID_CODE`, `FIELD_NOT_ALLOWED`) have no banner copy.
 */
export const DUE_ERROR_COPY: Record<string, string> = {
  NO_RATE_IN_FORCE:
    'No rate is in force on the first day of this period. Set a rate in the Institution’s Pricing tab first.',
  TOTAL_NEGATIVE: 'The total cannot be below ₹0.00. Reduce the deduction.',
  NOTE_REQUIRED: 'A note is required for the count or the adjustment you entered.',
  IDEMPOTENCY_KEY_REUSED:
    'Your first try reached the server with other details. Close this form and check the ledger before raising the due again.',
  IDEMPOTENCY_IN_PROGRESS: 'The first request is still being processed. Wait a moment and try again.',
  IDEMPOTENCY_KEY_REQUIRED: 'Something went wrong. Close the form and try again.',
};

/** Raising or editing on an Institution or Society that was deactivated meanwhile, or a due already settled. */
export const RAISE_ERROR_COPY: Record<string, string> = {
  ...DUE_ERROR_COPY,
  INVALID_STATE: 'This Institution or its Society is deactivated, so no due can be raised for it.',
};

export const SETTLED_ERROR_COPY: Record<string, string> = {
  ...DUE_ERROR_COPY,
  INVALID_STATE: 'This due is already paid or cancelled and can no longer be changed. Reload to see it.',
};

/** Under the proof field and on a due with none (API design 15.2, purpose 15). */
export const PROOF_HINT = 'A JPEG, PNG, WebP or PDF up to 5 MB.';

/** The tick that lets the Society's Owners open a proof (PLT-73), and what it means. */
export const SHOW_TO_SCHOOL = 'Show to school';
export const SHOW_TO_SCHOOL_HINT =
  'The Society’s Owners can open the proof. Otherwise only BravyNix admins see it.';

/** What correcting or undoing a payment can refuse with, beyond the shared copy (PLT-70, PLT-71). */
export const PAYMENT_ERROR_COPY: Record<string, string> = {
  INVALID_STATE: 'This due is not paid any more. Reload to see it.',
};

/** What the receipt calls can refuse with, beyond the shared copy (PLT-68, PLT-69, PLT-72). */
export const RECEIPT_ERROR_COPY: Record<string, string> = {
  INVALID_STATE: 'This due is not paid any more, or this Society’s data is being deleted. Reload to see it.',
  NOT_FOUND: 'This receipt was taken back. Reload to see it.',
};

/** What the proof calls can refuse with, beyond the shared copy (PLT-65 to PLT-67, PLT-73). */
export const PROOF_ERROR_COPY: Record<string, string> = {
  INVALID_STATE:
    'This due is not paid any more, or this Society’s data is being deleted, so no proof can be added. Reload to see it.',
  NOT_FOUND: 'This due has no proof any more. Reload to see it.',
};
