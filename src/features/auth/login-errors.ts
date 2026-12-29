import { ApiError } from '@/lib/api/api-error';
import type { Translate } from '@/words/words';

/**
 * Copy for each sign-in error code (API design 6.2, 10.1, 10.2), in the app's words. The UI branches on `code`; the
 * server's `message` is the fallback for codes this table does not know yet. The authenticator codes are seen only by
 * a Super Admin, so they are in English.
 */
export function loginErrorMessage(t: Translate, error: unknown): string {
  if (!(error instanceof ApiError)) return t('errorGeneric');
  const lock = error.retryAfterSeconds;
  switch (error.code) {
    case 'OTP_INVALID': {
      const left = Number(error.details.attemptsLeft);
      return error.details.attemptsLeft !== undefined && Number.isFinite(left)
        ? t('errorOtpInvalid', { count: left })
        : t('errorOtpInvalidNoCount');
    }
    case 'OTP_EXPIRED':
      return t('errorOtpExpired');
    case 'OTP_ATTEMPTS_EXCEEDED':
      // The fifth wrong code locks the email, and the answer says for how long (API design 6.2).
      return lock
        ? t('errorOtpAttemptsLocked', { duration: lockDuration(t, lock) })
        : t('errorOtpAttemptsExceeded');
    case 'OTP_RESEND_TOO_SOON':
      return t('errorOtpResendTooSoon');
    case 'OTP_REQUEST_LIMIT':
      return t('errorOtpRequestLimit');
    case 'AUTH_LOCKED':
      return lock ? t('errorAuthLockedFor', { duration: lockDuration(t, lock) }) : t('errorAuthLocked');
    case 'RATE_LIMITED':
      return t('errorRateLimited');
    case 'ACCOUNT_BLOCKED':
      return t('errorAccountBlocked');
    // The Super Admin access was taken away between the email code and the authenticator code.
    case 'CONSOLE_NOT_ALLOWED':
      return 'Your Super Admin access has been removed. Sign in again.';
    // API design 6.2, 8.1.
    case 'MFA_INVALID':
      return mfaTriesSpent(error)
        ? 'Too many incorrect authenticator codes. Start again.'
        : 'Incorrect authenticator code. Check the time on your phone and try again.';
    case 'MFA_TOKEN_EXPIRED':
      return 'This sign-in took too long. Start again.';
    // The token's state and the account's disagree, for instance after setup in another tab.
    case 'MFA_ALREADY_ENROLLED':
      return 'An authenticator app is already set up for this account. Start again and enter its code.';
    case 'MFA_NOT_ENROLLED':
      return 'Set up your authenticator app first. Start again.';
    case 'NETWORK_ERROR':
      return t('errorNetwork');
  }
  if (error.status >= 500 && error.requestId) {
    return t('errorWithRequestId', { requestId: error.requestId });
  }
  return error.message || t('errorGeneric');
}

/**
 * A lock of 30 minutes or 24 hours, in the words the lockout email uses. It
 * rounds up, so nobody tries again a minute early and is refused.
 */
function lockDuration(t: Translate, seconds: number): string {
  return seconds >= 3600
    ? t('durationHours', { count: Math.ceil(seconds / 3600) })
    : t('durationMinutes', { count: Math.max(1, Math.ceil(seconds / 60)) });
}

/** The email is locked: a new code cannot be requested, so the screen offers a fresh start rather than Resend. */
export function isLockedOut(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'AUTH_LOCKED' ||
      (error.code === 'OTP_ATTEMPTS_EXCEEDED' && error.retryAfterSeconds !== null))
  );
}

/** The last wrong code a sign-in token allows: the token is dead (API design 10.2b). */
function mfaTriesSpent(error: ApiError): boolean {
  return error.code === 'MFA_INVALID' && error.details.attemptsLeft === 0;
}

/** Errors after which the current code or MFA token is dead and the flow restarts. */
export function isRestartError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (mfaTriesSpent(error) ||
      [
        'OTP_EXPIRED',
        'OTP_ATTEMPTS_EXCEEDED',
        'AUTH_LOCKED',
        'MFA_TOKEN_EXPIRED',
        'MFA_ALREADY_ENROLLED',
        'MFA_NOT_ENROLLED',
      ].includes(error.code))
  );
}

/** "asha.rao@bravynix.in" → "a••••@bravynix.in" (STITCH_PROMPT screen 2). */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}••••@${domain}`;
}
