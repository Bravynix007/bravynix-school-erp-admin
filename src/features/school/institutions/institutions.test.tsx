import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import type * as UploadFileModule from '@/lib/files/upload-file';
import { setLanguage } from '@/words/language';
import { WordsProvider, type Translate } from '@/words/words';
import { logoErrorMessage } from '../errors';
import { InstitutionScreen } from './institution-screen';
import { createSchoolInstitutionsApi } from './institutions-api';
import { InstitutionsScreen } from './institutions-screen';
import type { Institution } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), setLogo: vi.fn() }));
vi.mock('./institutions-api', async (original) => ({
  ...(await original<object>()),
  schoolInstitutionsApi: api,
}));

const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-file', async (original) => ({
  ...(await original<typeof UploadFileModule>()),
  uploadFile: upload,
}));

const signedIn = vi.hoisted(() => ({ roleCode: 2 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: signedIn.roleCode } } } }),
}));

const router = vi.hoisted(() => ({ push: vi.fn() }));
const address = vi.hoisted(() => ({ id: 'i1' as string | null }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(address.id === null ? '' : `id=${address.id}`),
}));

const ADMIN = 3;
const TEACHER = 4;
const logoUrl = 'https://files.school.test/logo.png';
const picture = new File(['png'], 'logo.png', { type: 'image/png' });

function institution(overrides: Partial<Institution> = {}): Institution {
  return {
    id: 'i1',
    version: 1,
    code: 'SVHS',
    name: 'Sri Vidya High School',
    place: 'Whitefield',
    boardCode: 1,
    affiliationNumber: '830123',
    gstin: '29ABCDE1234F1Z5',
    email: 'office@school.test',
    phone: { countryCode: '91', number: '9000000000' },
    telephone: '080 0000 0000',
    address: {
      line1: '12 Temple Road',
      line2: 'Near the lake',
      pincode: '560066',
      countryId: 'in',
      stateId: 'ka',
      cityId: 'blr',
    },
    classesOffered: [
      { id: 'cat1', name: 'Primary' },
      { id: 'cat2', name: 'High school' },
    ],
    logoFileId: null,
    logoUrl: null,
    ...overrides,
  };
}

const bare = () =>
  institution({
    place: null,
    boardCode: null,
    affiliationNumber: null,
    gstin: null,
    email: null,
    phone: null,
    telephone: null,
    address: {
      line1: '12 Temple Road',
      line2: null,
      pincode: null,
      countryId: null,
      stateId: null,
      cityId: null,
    },
    classesOffered: [],
  });

const notFound = new ApiError(404, 'NOT_FOUND', 'not found', 'req-1');

function show(node: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <WordsProvider>{node}</WordsProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

/** What a label of the details says beside it, or null while the row is not shown. */
const detail = (label: string) =>
  screen.queryByText(label, { selector: 'dt' })?.nextElementSibling?.textContent ?? null;
const logoInput = () =>
  screen.getByLabelText<HTMLInputElement>('Logo of Sri Vidya High School', { selector: 'input' });
const logoImage = () => document.querySelector(`img[src="${logoUrl}"]`);

beforeEach(() => {
  vi.clearAllMocks();
  signedIn.roleCode = 2;
  address.id = 'i1';
});

afterEach(() => setLanguage('en'));

describe('the calls', () => {
  it('reads the list and one Institution, and sets or clears its logo', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createSchoolInstitutionsApi({ data } as unknown as ApiClient);

    await calls.list();
    await calls.get('a/b');
    await calls.setLogo('i1', 'f9');
    await calls.setLogo('i1', null);

    expect(data.mock.calls).toEqual([
      ['institutions'],
      ['institutions/a%2Fb'],
      ['institutions/i1/logo', { method: 'PUT', body: { logoFileId: 'f9' } }],
      ['institutions/i1/logo', { method: 'PUT', body: { logoFileId: null } }],
    ]);
  });
});

describe('the list', () => {
  const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);

  it('shows each Institution with its code, place, board and logo, and opens one', async () => {
    api.list.mockResolvedValue([
      institution({ logoUrl }),
      institution({ id: 'i2', name: 'Sri Vidya Play Home', code: 'SVPH', place: null, boardCode: null }),
    ]);
    show(<InstitutionsScreen />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');

    expect(await screen.findByRole('table', { name: 'Institutions' })).toBeInTheDocument();
    const [first, second] = rows();
    expect(first).toHaveTextContent('Sri Vidya High School');
    expect(first).toHaveTextContent('SVHS');
    expect(first).toHaveTextContent('Whitefield');
    expect(first).toHaveTextContent('CBSE');
    expect(first?.querySelector('img')).toHaveAttribute('src', logoUrl);
    expect(second).toHaveTextContent('—');

    await userEvent.click(screen.getByText('Sri Vidya Play Home'));
    expect(router.push).toHaveBeenCalledWith('/school/institutions/view?id=i2');
  });

  it('keeps what was read, and says so, when reading it again fails', async () => {
    api.list
      .mockResolvedValueOnce([institution()])
      .mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'broke', 'req-3'));
    const queryClient = show(<InstitutionsScreen />);
    await screen.findByRole('table');
    await act(() => queryClient.refetchQueries());

    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(screen.getByText('Sri Vidya High School')).toBeInTheDocument();
    expect(screen.queryByText('INTERNAL_ERROR')).not.toBeInTheDocument();
  });

  it('says so when there is none', async () => {
    api.list.mockResolvedValue([]);
    show(<InstitutionsScreen />);
    expect(await screen.findByText('No Institutions yet')).toBeInTheDocument();
    expect(screen.getByText('There is no active Institution for you to work in.')).toBeInTheDocument();
  });

  it('says why the list could not be read, and reads it again', async () => {
    api.list
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'broken', 'req-1'))
      .mockResolvedValue([institution()]);
    show(<InstitutionsScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent('INTERNAL_ERROR');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Sri Vidya High School')).toBeInTheDocument();
  });

  it('is open to an Institution Admin', async () => {
    signedIn.roleCode = ADMIN;
    api.list.mockResolvedValue([institution()]);
    show(<InstitutionsScreen />);
    expect(await screen.findByText('Sri Vidya High School')).toBeInTheDocument();
  });

  it('is not for a teacher, and asks the server for nothing', () => {
    signedIn.roleCode = TEACHER;
    show(<InstitutionsScreen />);
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('one Institution', () => {
  it('keeps the details, and says so, when reading them again fails', async () => {
    api.get
      .mockResolvedValueOnce(institution())
      .mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'broke', 'req-3'));
    const queryClient = show(<InstitutionScreen />);
    await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' });
    await act(() => queryClient.refetchQueries());

    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(detail('Code')).toBe('SVHS');
  });

  it('shows its details, contact and classes offered', async () => {
    api.get.mockResolvedValue(institution());
    show(<InstitutionScreen />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' }),
    ).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('i1');
    expect(detail('Code')).toBe('SVHS');
    expect(detail('Place')).toBe('Whitefield');
    expect(detail('Board')).toBe('CBSE');
    expect(detail('Affiliation number')).toBe('830123');
    expect(detail('GSTIN')).toBe('29ABCDE1234F1Z5');
    expect(detail('Address')).toBe('12 Temple Road\nNear the lake\n560066');
    expect(detail('Email')).toBe('office@school.test');
    expect(detail('Phone')).toBe('+91 9000000000');
    expect(detail('Telephone')).toBe('080 0000 0000');
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      expect.arrayContaining(['Primary', 'High school']),
    );
    expect(screen.getByRole('link', { name: 'Institutions' })).toHaveAttribute(
      'href',
      '/school/institutions',
    );
  });

  it('leaves out what is not set, and says when no class category is offered', async () => {
    api.get.mockResolvedValue(bare());
    show(<InstitutionScreen />);

    expect(await screen.findByText('No class categories are offered yet.')).toBeInTheDocument();
    expect(detail('Address')).toBe('12 Temple Road');
    for (const label of ['Place', 'Board', 'Affiliation number', 'GSTIN', 'Email', 'Phone', 'Telephone']) {
      expect(detail(label)).toBeNull();
    }
  });

  it('leaves out a board this version does not know', async () => {
    api.get.mockResolvedValue(institution({ boardCode: 99 }));
    show(<InstitutionScreen />);
    await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' });
    expect(detail('Board')).toBeNull();
  });

  it('says an Institution that is not there was not found, and reads it again when asked', async () => {
    api.get.mockRejectedValueOnce(notFound).mockResolvedValue(institution());
    show(<InstitutionScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This Institution could not be found. It may have been deactivated.',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' }),
    ).toBeInTheDocument();
  });

  it('asks the server for nothing when the address names no Institution', () => {
    address.id = null;
    show(<InstitutionScreen />);
    expect(screen.getByRole('heading', { name: /could not be found/ })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('is not for a teacher', () => {
    signedIn.roleCode = TEACHER;
    show(<InstitutionScreen />);
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('has its words in the person’s language', async () => {
    setLanguage('kn');
    api.get.mockResolvedValue(institution());
    show(<InstitutionScreen />);
    await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' });
    expect(screen.getByRole('navigation', { name: 'ಬ್ರೆಡ್‌ಕ್ರಂಬ್' })).toBeInTheDocument();
    expect(screen.queryByText('Classes offered')).not.toBeInTheDocument();
  });
});

describe('the logo', () => {
  it('is added: uploaded for this Institution, set, and shown', async () => {
    api.get
      .mockResolvedValueOnce(institution())
      .mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    upload.mockResolvedValue({ id: 'f9', url: logoUrl });
    api.setLogo.mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    show(<InstitutionScreen />);
    await screen.findByRole('button', { name: 'Add logo' });
    expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument();
    expect(logoInput()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');

    await userEvent.upload(logoInput(), picture);

    expect(upload).toHaveBeenCalledWith({ purpose: 2, institutionId: 'i1' }, picture);
    await waitFor(() => expect(api.setLogo).toHaveBeenCalledWith('i1', 'f9'));
    expect(await screen.findByRole('button', { name: 'Change logo' })).toBeInTheDocument();
    expect(logoImage()).not.toBeNull();
  });

  it('is removed', async () => {
    api.get
      .mockResolvedValueOnce(institution({ logoFileId: 'f9', logoUrl }))
      .mockResolvedValue(institution());
    api.setLogo.mockResolvedValue(institution());
    show(<InstitutionScreen />);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove logo' }));

    expect(api.setLogo).toHaveBeenCalledWith('i1', null);
    expect(upload).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Add logo' })).toHaveFocus();
    expect(logoImage()).toBeNull();
  });

  it('does not say it is uploading while the logo is removed', async () => {
    api.get.mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    api.setLogo.mockReturnValue(new Promise(() => {}));
    show(<InstitutionScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove logo' }));
    expect(screen.queryByText('Uploading logo')).not.toBeInTheDocument();
  });

  it('reads the list again too, which shows the logo', async () => {
    api.list.mockResolvedValue([institution({ logoFileId: 'f9', logoUrl })]);
    api.get.mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    api.setLogo.mockResolvedValue(institution());
    show(
      <>
        <InstitutionsScreen />
        <InstitutionScreen />
      </>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Remove logo' }));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('reads the Institution again when the answer to a change is lost', async () => {
    api.get
      .mockResolvedValueOnce(institution({ logoFileId: 'f9', logoUrl }))
      .mockResolvedValue(institution());
    api.setLogo.mockRejectedValue(ApiError.network(new TypeError('lost')));
    show(<InstitutionScreen />);

    await userEvent.click(await screen.findByRole('button', { name: 'Remove logo' }));

    // The server had taken it off, so the page does, and still says the request failed.
    expect(await screen.findByRole('button', { name: 'Add logo' })).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('NETWORK_ERROR');
  });

  it('sends one change at a time and says it is uploading', async () => {
    api.get.mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    upload.mockReturnValue(new Promise(() => {}));
    show(<InstitutionScreen />);
    await screen.findByRole('button', { name: 'Change logo' });

    await userEvent.upload(logoInput(), picture);
    expect(await screen.findByText('Uploading logo')).toBeInTheDocument();
    await userEvent.upload(logoInput(), picture);
    await userEvent.click(screen.getByRole('button', { name: 'Remove logo' }));

    expect(upload).toHaveBeenCalledTimes(1);
    expect(api.setLogo).not.toHaveBeenCalled();
  });

  it('says why a change failed, and lets it be tried again', async () => {
    api.get.mockResolvedValue(institution());
    upload
      .mockRejectedValueOnce(new ApiError(413, 'FILE_TOO_LARGE', 'too large', 'req-9'))
      .mockResolvedValue({ id: 'f9', url: logoUrl });
    api.setLogo.mockResolvedValue(institution({ logoFileId: 'f9', logoUrl }));
    show(<InstitutionScreen />);
    await screen.findByRole('button', { name: 'Add logo' });

    await userEvent.upload(logoInput(), picture);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This file is larger than 5 MB. Choose a smaller one.');
    expect(alert).toHaveTextContent('FILE_TOO_LARGE');
    expect(api.setLogo).not.toHaveBeenCalled();

    await userEvent.upload(logoInput(), picture);
    await waitFor(() => expect(api.setLogo).toHaveBeenCalledWith('i1', 'f9'));
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['FILE_EMPTY', 'errorFileEmpty'],
    ['FILE_TOO_LARGE', 'errorFileTooLarge'],
    ['FILE_TYPE_NOT_ALLOWED', 'errorFileTypeNotAllowed'],
    ['FILE_CHECK_FAILED', 'errorFileCheckFailed'],
    ['UPLOAD_NOT_FOUND', 'errorFileNotArrived'],
    ['UPLOAD_FAILED', 'errorFileRefused'],
    ['VALIDATION_FAILED', 'errorLogoNotUsable'],
    ['NOT_FOUND', 'errorFileSchoolNotFound'],
    ['FORBIDDEN', 'errorForbidden'],
  ])('has its own sentence for %s', (code, key) => {
    const words = ((word: string) => word) as unknown as Translate;
    expect(logoErrorMessage(words, new ApiError(400, code, 'refused', null))).toBe(key);
  });
});
