import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type * as AuthApiModule from '@/lib/auth/auth-api';
import { takeSignIn } from '@/words/language';
import { LoginFlow } from './login-flow';

const replace = vi.fn();
const signedIn = vi.fn();

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/auth/session', () => ({ useSession: () => ({ signedIn }) }));
vi.mock('qrcode.react', () => ({ QRCodeSVG: ({ title }: { title: string }) => <svg aria-label={title} /> }));

const authApi = vi.hoisted(() => ({
  requestOtp: vi.fn(),
  verifyOtp: vi.fn(),
  enrolMfa: vi.fn(),
  verifyMfa: vi.fn(),
}));
vi.mock('@/lib/auth/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthApiModule>()),
  authApi,
}));

const tokens = {
  accessToken: 'access-1',
  accessTokenExpiresAt: '2026-10-23T05:00:00.000Z',
  person: {
    id: 'p1',
    email: 'ananya.rao@bravynix.in',
    firstName: 'Ananya',
    lastName: 'Rao',
    preferredLanguage: 'en',
  },
};

function renderFlow() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<LoginFlow />, { wrapper });
}

async function reachCodeStep() {
  authApi.requestOtp.mockResolvedValue({ resendAfterSeconds: 60, expiresInSeconds: 600 });
  renderFlow();
  await userEvent.type(screen.getByLabelText('Email address'), 'Ananya.Rao@bravynix.in');
  await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
  await screen.findByText('Enter the code');
}

async function typeCode(code: string) {
  await userEvent.click(screen.getAllByRole('textbox')[0]!);
  await userEvent.keyboard(code);
}

describe('LoginFlow', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects an invalid email before calling the API', async () => {
    renderFlow();
    await userEvent.type(screen.getByLabelText('Email address'), 'ananya@');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/Enter a valid email address/)).toBeInTheDocument();
    expect(authApi.requestOtp).not.toHaveBeenCalled();
  });

  it('sends a lower-cased email and shows the masked address with the resend timer', async () => {
    await reachCodeStep();
    expect(authApi.requestOtp).toHaveBeenCalledWith('ananya.rao@bravynix.in');
    expect(screen.getByText('a••••@bravynix.in')).toBeInTheDocument();
    expect(screen.getByText(/Resend code in 1:00|Resend code in 0:59/)).toBeInTheDocument();
  });

  it('shows attempts left after a wrong code', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockRejectedValue(new ApiError(401, 'OTP_INVALID', 'x', 'r', [], { attemptsLeft: 3 }));
    await typeCode('111111');
    expect(await screen.findByText('Incorrect code. 3 attempts left.')).toBeInTheDocument();
  });

  it('after the fifth wrong code says how long the email is locked and offers only a fresh start', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockRejectedValue(new ApiError(401, 'OTP_ATTEMPTS_EXCEEDED', 'x', 'r', [], {}, 1800));
    await typeCode('111111');
    expect(await screen.findByText('Too many incorrect codes. Try again in 30 minutes.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend code' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Resend code in/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(await screen.findByLabelText('Email address')).toBeInTheDocument();
  });

  it('shows the lock when it comes from Resend after a wrong code', async () => {
    authApi.requestOtp.mockResolvedValueOnce({ resendAfterSeconds: 0, expiresInSeconds: 600 });
    renderFlow();
    await userEvent.type(screen.getByLabelText('Email address'), 'ananya.rao@bravynix.in');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByText('Enter the code');

    authApi.verifyOtp.mockRejectedValue(new ApiError(401, 'OTP_INVALID', 'x', 'r', [], { attemptsLeft: 1 }));
    await typeCode('111111');
    await screen.findByText('Incorrect code. 1 attempt left.');

    authApi.requestOtp.mockRejectedValue(new ApiError(423, 'AUTH_LOCKED', 'x', 'r', [], {}, 1800));
    await userEvent.click(await screen.findByRole('button', { name: 'Resend code' }));
    expect(await screen.findByText('Too many failed sign-ins. Try again in 30 minutes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toHaveFocus();
  });

  it('enrols the authenticator once on first login, then signs in', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-1', mfaEnrolled: false });
    authApi.enrolMfa.mockResolvedValue({
      setupUri: 'otpauth://totp/BravyNix?secret=ABC',
      secret: 'JBSW Y3DP EHPK 3PXP',
    });
    authApi.verifyMfa.mockResolvedValue(tokens);

    await typeCode('482017');
    expect(await screen.findByText('Set up your authenticator app')).toBeInTheDocument();
    expect(await screen.findByText('JBSW Y3DP EHPK 3PXP')).toBeInTheDocument();
    expect(screen.getByText(/Shown only once/)).toBeInTheDocument();
    expect(authApi.enrolMfa).toHaveBeenCalledTimes(1);

    await typeCode('135790');
    await waitFor(() => expect(signedIn).toHaveBeenCalledWith('access-1'));
    expect(authApi.verifyMfa).toHaveBeenCalledWith('mfa-1', '135790');
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('offers Try again and Start again when enrolment fails (review C8)', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-1', mfaEnrolled: false });
    authApi.enrolMfa
      .mockRejectedValueOnce(ApiError.network(new TypeError('Failed to fetch')))
      .mockResolvedValueOnce({ setupUri: 'otpauth://totp/BravyNix?secret=ABC', secret: 'JBSW Y3DP' });

    await typeCode('482017');
    expect(await screen.findByText(/Can't reach the server/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('JBSW Y3DP')).toBeInTheDocument();
    expect(authApi.enrolMfa).toHaveBeenCalledTimes(2);
  });

  it('offers only Start again when enrolment fails for good (re-review R-C8)', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-1', mfaEnrolled: false });
    authApi.enrolMfa.mockRejectedValueOnce(new ApiError(403, 'CONSOLE_NOT_ALLOWED', 'x', 'r'));

    await typeCode('482017');
    expect(
      await screen.findByText('Your Super Admin access has been removed. Sign in again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument();
  });

  it('waits out Retry-After before enrolment can be tried again (re-review R-C8)', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-1', mfaEnrolled: false });
    authApi.enrolMfa.mockRejectedValueOnce(new ApiError(429, 'RATE_LIMITED', 'x', 'r', [], {}, 30));

    await typeCode('482017');
    expect(await screen.findByRole('button', { name: 'Try again in 0:30' })).toBeDisabled();
  });

  it('starts again when the MFA token has expired', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-2', mfaEnrolled: true });
    authApi.verifyMfa.mockRejectedValue(new ApiError(401, 'MFA_TOKEN_EXPIRED', 'x', 'r'));
    await typeCode('482017');
    await screen.findByText('Enter the code from your authenticator app');
    await typeCode('135790');
    expect(await screen.findByText('This sign-in took too long. Start again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Start again' }));
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
  });

  it('ends the sign-in on the fifth wrong authenticator code and moves focus to Start again', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-2', mfaEnrolled: true });
    authApi.verifyMfa.mockRejectedValue(new ApiError(401, 'MFA_INVALID', 'x', 'r', [], { attemptsLeft: 0 }));
    await typeCode('482017');
    await screen.findByText('Enter the code from your authenticator app');
    await typeCode('135790');
    expect(
      await screen.findByText('Too many incorrect authenticator codes. Start again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start again' })).toHaveFocus();
  });

  it('asks an enrolled Super Admin for the authenticator code only', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue({ mfaRequired: true, mfaToken: 'mfa-2', mfaEnrolled: true });
    await typeCode('482017');
    expect(await screen.findByText('Enter the code from your authenticator app')).toBeInTheDocument();
    expect(authApi.enrolMfa).not.toHaveBeenCalled();
  });

  it('signs a school user in with the email code alone, and notes the language it was read in', async () => {
    await reachCodeStep();
    authApi.verifyOtp.mockResolvedValue(tokens);
    await typeCode('482017');
    await waitFor(() => expect(signedIn).toHaveBeenCalledWith('access-1'));
    expect(replace).toHaveBeenCalledWith('/');
    expect(takeSignIn()).toEqual({ shown: 'en', picked: false, remembered: false });
  });

  it('goes back to the email with "Use a different email"', async () => {
    await reachCodeStep();
    await userEvent.click(screen.getByRole('button', { name: 'Use a different email' }));
    expect(screen.getByLabelText('Email address')).toHaveValue('ananya.rao@bravynix.in');
  });
});
