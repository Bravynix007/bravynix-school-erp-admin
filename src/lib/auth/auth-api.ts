import { api, CONSOLE_CSRF_HEADER, type ApiClient } from '@/lib/api/client';

/** `clientType` 2 is a browser: the console and the schools' web version (API design 10.1). */
const BROWSER = 2;

export interface OtpRequested {
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

export interface MfaChallenge {
  mfaRequired: true;
  mfaToken: string;
  mfaEnrolled: boolean;
}

export interface LoginTokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  person: {
    id: string;
    email: string;
    /** Null until the person's name is known (API design 10.2). */
    firstName: string | null;
    lastName: string | null;
    preferredLanguage: string;
  };
}

export interface MfaEnrolment {
  /** otpauth:// URI for the authenticator app; shown once. */
  setupUri: string;
  secret: string;
}

/** A child of the Student / Parent context (API design 10.2). */
export interface LinkedChild {
  studentId: string;
  firstName: string;
  lastName: string | null;
  institutionName: string;
  /** Both null while the child is not placed in a class. */
  className: string | null;
  sectionName: string | null;
  /** The child's data answers 403 (API design 6.5). */
  isBlocked: boolean;
  /** The child has left and still owes fees: only their fees open. */
  feesOnly: boolean;
}

/** One role the person can act in (API design 10.2). */
export interface RoleContext {
  roleCode: number;
  societyId: string | null;
  societyName: string | null;
  isBlocked: boolean;
  /** Teacher and Staff only: their own staff record, and the Institution it is in. */
  staffMemberId?: string;
  homeInstitutionId?: string;
  /** Student / Parent only. */
  children?: LinkedChild[];
}

/** Who is signed in and which role the session acts as (ME-01, API design 10.4a). */
export interface Me {
  /** The role in use, 1 to 5; null until the person has chosen one. */
  userType: number | null;
  session: { activeContext: RoleContext | null };
  person: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    preferredLanguage: string;
  };
  contexts: RoleContext[];
}

/** AUTH-06: the token that acts as the chosen role (API design 10.4). */
export interface SwitchedRole {
  accessToken: string;
  userType: number | null;
  activeContext: RoleContext;
}

/** The browser's sign-in and session calls: AUTH-01 to 04 and 06 to 08, ME-01 and ME-02 (API design 9.1, 10). */
export function createAuthApi(client: ApiClient = api) {
  return {
    requestOtp(email: string) {
      return client.data<OtpRequested>('auth/otp', {
        method: 'POST',
        anonymous: true,
        body: { email, clientType: BROWSER },
      });
    },
    verifyOtp(email: string, code: string) {
      return client.data<MfaChallenge | LoginTokens>('auth/otp/verify', {
        method: 'POST',
        anonymous: true,
        body: { email, code, clientType: BROWSER },
      });
    },
    enrolMfa(mfaToken: string) {
      return client.data<MfaEnrolment>('auth/mfa/enrol', {
        method: 'POST',
        anonymous: true,
        body: { mfaToken },
      });
    },
    verifyMfa(mfaToken: string, code: string) {
      return client.data<LoginTokens>('auth/mfa/verify', {
        method: 'POST',
        anonymous: true,
        body: { mfaToken, code },
      });
    },
    me() {
      return client.data<Me>('me');
    },
    changeLanguage(preferredLanguage: string) {
      return client.data<Me>('me', { method: 'PATCH', body: { preferredLanguage } });
    },
    switchRole({ roleCode, societyId }: Pick<RoleContext, 'roleCode' | 'societyId'>) {
      return client.data<SwitchedRole>('auth/context', {
        method: 'POST',
        // Role 5 is the person across Societies and names none.
        body: societyId ? { roleCode, societyId } : { roleCode },
      });
    },
    logout() {
      return client.data<null>('auth/logout', { method: 'POST', headers: CONSOLE_CSRF_HEADER });
    },
    logoutAll() {
      return client.data<null>('auth/logout-all', { method: 'POST', headers: CONSOLE_CSRF_HEADER });
    },
  };
}

export const authApi = createAuthApi();

export function isMfaChallenge(value: MfaChallenge | LoginTokens): value is MfaChallenge {
  return 'mfaRequired' in value && value.mfaRequired === true;
}
