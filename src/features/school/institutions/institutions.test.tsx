import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import type * as UploadFileModule from '@/lib/files/upload-file';
import { ToastProvider } from '@/components/ui/toast';
import { setLanguage } from '@/words/language';
import { WordsProvider, type Translate } from '@/words/words';
import { ownErrorMessage } from '../errors';
import { LOGO_ERRORS } from './errors';
import { createSchoolMastersApi, type MasterList } from '../masters/masters-api';
import { schoolNavigation } from '../school-navigation';
import { SchoolRoot } from '../school-root';
import { InstitutionAddScreen } from './institution-add-screen';
import { InstitutionEditScreen } from './institution-edit-screen';
import { InstitutionScreen } from './institution-screen';
import { institutionChange, newInstitution, valuesOf } from './institution-values';
import { createSchoolInstitutionsApi } from './institutions-api';
import { InstitutionsScreen } from './institutions-screen';
import type { Institution } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
  setLogo: vi.fn(),
}));
const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', async (original) => ({
  ...(await original<object>()),
  schoolMastersApi: { list: masters },
}));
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

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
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

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function show(node: ReactNode, queryClient = newClient()) {
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{node}</WordsProvider>
      </ToastProvider>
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
/** The one alert on the page that says something: the toasts' region is there, empty, all along. */
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });

const LISTS: Record<MasterList['type'], { id: string; name: string }[]> = {
  'class-categories': [
    { id: 'cat1', name: 'Primary' },
    { id: 'cat3', name: 'Pre-primary' },
  ],
  'predefined-classes': [],
  'predefined-sections': [],
  designations: [],
  countries: [{ id: 'in', name: 'India' }],
  states: [
    { id: 'ka', name: 'Karnataka' },
    { id: 'tn', name: 'Tamil Nadu' },
  ],
  cities: [{ id: 'blr', name: 'Bengaluru' }],
};

beforeEach(() => {
  vi.resetAllMocks();
  signedIn.roleCode = 2;
  address.id = 'i1';
  masters.mockImplementation(async (list: MasterList) => LISTS[list.type]);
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

  it('reads, adds and takes away an Institution’s Admins', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const request = vi.fn().mockResolvedValue({ data: [], meta: { totalItems: 0 } });
    const calls = createSchoolInstitutionsApi({ data, request } as unknown as ApiClient);

    await calls.admins('a/b', 2);
    await calls.grantAdmin('i1', 'm1');
    await calls.revokeAdmin('i1', 'm/1');

    expect(request.mock.calls).toEqual([['institutions/a%2Fb/admins', { query: { page: 2, limit: 100 } }]]);
    expect(data.mock.calls).toEqual([
      ['institutions/i1/admins', { method: 'POST', body: { staffMemberId: 'm1' } }],
      ['institutions/i1/admins/m%2F1', { method: 'DELETE' }],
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
    expect(screen.getByText('Loading')).toBeInTheDocument();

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
    expect(await banner()).toHaveTextContent('INTERNAL_ERROR');

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Sri Vidya High School')).toBeInTheDocument();
  });

  it('is open to an Institution Admin, who cannot add one', async () => {
    signedIn.roleCode = ADMIN;
    api.list.mockResolvedValue([institution()]);
    show(<InstitutionsScreen />);
    expect(await screen.findByText('Sri Vidya High School')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add Institution' })).not.toBeInTheDocument();
  });

  it('lets an Owner add one', async () => {
    api.list.mockResolvedValue([]);
    show(<InstitutionsScreen />);
    expect(screen.getByRole('link', { name: 'Add Institution' })).toHaveAttribute(
      'href',
      '/school/institutions/new',
    );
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
    expect(await banner()).toHaveTextContent(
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
    expect(await screen.findByRole('navigation', { name: 'ಬ್ರೆಡ್‌ಕ್ರಂಬ್' })).toBeInTheDocument();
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
    expect(await banner()).toHaveTextContent('NETWORK_ERROR');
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
    const alert = await banner();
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
    expect(ownErrorMessage(words, new ApiError(400, code, 'refused', null), LOGO_ERRORS)).toBe(key);
  });
});

const box = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const type = async (label: string | RegExp, value: string) => {
  await userEvent.clear(box(label));
  await userEvent.type(box(label), value);
};
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }));
const options = (label: string) =>
  within(screen.getByRole('combobox', { name: label }))
    .getAllByRole('option')
    .map((option) => option.textContent);
const refusedFields = (...fieldErrors: [string, string][]) =>
  new ApiError(
    400,
    'VALIDATION_FAILED',
    'refused',
    'req-2',
    fieldErrors.map(([field, message]) => ({ field, code: 'INVALID', message })),
  );

describe('what the form sends', () => {
  const typed = {
    ...valuesOf(),
    name: '  Sri Vidya Play Home ',
    code: ' SVPH ',
    gstin: ' 29abcde1234f1z5 ',
    phoneCountryCode: ' +91 ',
    phoneNumber: '90000 00000',
    line1: ' 1 Temple Road ',
    boardCode: '2',
    countryId: 'in',
  };

  it('leaves out of a new one what was left empty, and tidies what was typed', () => {
    expect(newInstitution(typed)).toEqual({
      name: 'Sri Vidya Play Home',
      code: 'SVPH',
      classesOffered: [],
      boardCode: 2,
      gstin: '29ABCDE1234F1Z5',
      phone: { countryCode: '91', number: '9000000000' },
      address: { line1: '1 Temple Road', countryId: 'in' },
    });
  });

  it('sends a change with null for what was emptied, and never the code', () => {
    const change = institutionChange({ ...typed, gstin: '', phoneNumber: ' ', boardCode: '' }, 4);
    expect(change).toEqual({
      version: 4,
      name: 'Sri Vidya Play Home',
      classesOffered: [],
      place: null,
      boardCode: null,
      affiliationNumber: null,
      gstin: null,
      email: null,
      telephone: null,
      phone: null,
      address: {
        line1: '1 Temple Road',
        line2: null,
        pincode: null,
        countryId: 'in',
        stateId: null,
        cityId: null,
      },
    });
  });

  it('starts from what is stored', () => {
    expect(institutionChange(valuesOf(institution()), 1)).toMatchObject({
      name: 'Sri Vidya High School',
      boardCode: 1,
      phone: { countryCode: '91', number: '9000000000' },
      classesOffered: ['cat1', 'cat2'],
      address: { line2: 'Near the lake', cityId: 'blr' },
    });
  });

  it('asks each list under its parent', async () => {
    const data = vi.fn().mockResolvedValue([]);
    const calls = createSchoolMastersApi({ data } as unknown as ApiClient);
    await calls.list({ type: 'countries' });
    await calls.list({ type: 'states', countryId: 'in' });
    expect(data.mock.calls).toEqual([
      ['masters/countries', { query: {} }],
      ['masters/states', { query: { countryId: 'in' } }],
    ]);
  });

  it('creates, changes and deactivates', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createSchoolInstitutionsApi({ data } as unknown as ApiClient);
    const body = institutionChange(valuesOf(institution()), 1);

    await calls.create(newInstitution(typed));
    await calls.update('i1', body);
    await calls.deactivate('i1');

    expect(data.mock.calls).toEqual([
      ['institutions', { method: 'POST', body: newInstitution(typed) }],
      ['institutions/i1', { method: 'PATCH', body }],
      ['institutions/i1', { method: 'DELETE' }],
    ]);
  });
});

describe('adding an Institution', () => {
  const ready = async () => {
    await screen.findByRole('checkbox', { name: 'Primary' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled'),
    );
  };

  it('saves what was typed, starting in the only country, and returns to the list', async () => {
    api.create.mockResolvedValue(institution({ id: 'i9' }));
    show(<InstitutionAddScreen />);
    await ready();
    expect(box(/^Country code/).value).toBe('91');
    expect(screen.getByRole('combobox', { name: 'State' })).not.toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'City' })).toBeDisabled();

    await type(/^Name/, 'Sri Vidya Play Home');
    await type(/^Code/, 'SVPH');
    await type(/^Address line 1/, '1 Temple Road');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Board' }), 'CBSE');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Pre-primary' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Primary' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Primary' }));
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'State' }), 'ka');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'City' }), 'blr');
    await save();

    expect(api.create).toHaveBeenCalledWith({
      name: 'Sri Vidya Play Home',
      code: 'SVPH',
      classesOffered: ['cat3'],
      boardCode: 1,
      address: { line1: '1 Temple Road', countryId: 'in', stateId: 'ka', cityId: 'blr' },
    });
    expect(await screen.findByText('Institution saved')).toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith('/school/institutions');
  });

  it('says which fields are required', async () => {
    show(<InstitutionAddScreen />);
    await ready();
    for (const label of [/^Name/, /^Code/, /^Address line 1/]) {
      expect(box(label)).toBeRequired();
    }
    expect(screen.getAllByText('Required')).toHaveLength(3);
  });

  it('shows the server’s reasons under their fields, goes to the first and drops each on an edit', async () => {
    api.create.mockRejectedValue(
      refusedFields(['name', 'name should not be empty'], ['phone', 'phone is not a number']),
    );
    show(<InstitutionAddScreen />);
    await ready();
    await save();

    expect(await screen.findByText('name should not be empty')).toBeInTheDocument();
    expect(screen.getByText('phone is not a number')).toBeInTheDocument();
    expect(screen.queryByText('VALIDATION_FAILED')).not.toBeInTheDocument();
    await waitFor(() => expect(box(/^Name/)).toHaveFocus());

    await userEvent.type(box(/^Name/), 'A');
    expect(screen.queryByText('name should not be empty')).not.toBeInTheDocument();
    await userEvent.type(box('Phone number'), '9');
    expect(screen.queryByText('phone is not a number')).not.toBeInTheDocument();
  });

  it.each([
    ['DUPLICATE', 409, 'Another Institution already uses this code.'],
    ['REFERENCE_INACTIVE', 422, 'Something you chose is no longer available. Choose again.'],
    ['FORBIDDEN', 403, 'You don’t have access to this.'],
  ])('says what %s means above the form, and can be saved again', async (code, status, sentence) => {
    api.create.mockRejectedValue(new ApiError(status, code, 'refused', 'req-3'));
    show(<InstitutionAddScreen />);
    await ready();
    await save();
    const alert = await screen.findByText(code);
    expect(alert.closest('[role="alert"]')).toHaveTextContent(sentence.replace('’', "'"));
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
  });

  it('takes the keyboard to the classes when the server refuses them', async () => {
    api.create.mockRejectedValue(refusedFields(['classesOffered', 'Choose at least one category.']));
    show(<InstitutionAddScreen />);
    await ready();
    await save();
    const first = screen.getByRole('checkbox', { name: 'Primary' });
    await waitFor(() => expect(first).toHaveFocus());
    expect(first).toHaveAccessibleDescription('Choose at least one category.');
  });

  it('marks required fields, and names the close button, in the person’s language', async () => {
    api.create.mockResolvedValue(institution({ id: 'i9' }));
    setLanguage('hi');
    show(
      <SchoolRoot>
        <InstitutionAddScreen />
      </SchoolRoot>,
    );
    expect((await screen.findAllByText('ज़रूरी')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
    const send = await screen.findByRole('button', { name: 'सेव करें' });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(send);
    expect(await screen.findByRole('button', { name: 'खारिज करें' })).toBeInTheDocument();
  });

  it('keeps the saved one and reads the list again', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['school', 'institutions'], [institution()]);
    api.create.mockResolvedValue(institution({ id: 'i9' }));
    show(<InstitutionAddScreen />, queryClient);
    await ready();
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(queryClient.getQueryData(['school', 'institutions', 'i9'])).toEqual(institution({ id: 'i9' }));
    expect(queryClient.getQueryState(['school', 'institutions'])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['school', 'institutions', 'i9'])?.isInvalidated).toBe(false);
  });

  it('brings the reason of a refused save into sight', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    api.create.mockRejectedValue(new ApiError(409, 'CATEGORY_IN_USE', 'in use', 'req-5'));
    show(<InstitutionAddScreen />);
    await ready();
    await save();
    await screen.findByText('CATEGORY_IN_USE');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    scroll.mockRestore();
  });

  it('says why a field the form does not have was refused above it', async () => {
    api.create.mockRejectedValue(refusedFields(['classesOffered.0', 'bad id']));
    show(<InstitutionAddScreen />);
    await ready();
    await save();
    expect(await screen.findByText('VALIDATION_FAILED')).toBeInTheDocument();
  });

  it('saves once however often Save is pressed', async () => {
    api.create.mockReturnValue(new Promise(() => {}));
    show(<InstitutionAddScreen />);
    await ready();
    await userEvent.dblClick(screen.getByRole('button', { name: 'Save' }));
    await userEvent.type(box(/^Name/), '{enter}');
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('does not save before the places are read, and reads them again when asked', async () => {
    let fails = true;
    masters.mockImplementation(async (list: MasterList) => {
      if (list.type === 'countries' && fails) throw new ApiError(500, 'INTERNAL_ERROR', 'broken', 'r');
      return LISTS[list.type];
    });
    show(<InstitutionAddScreen />);
    expect(await screen.findByText('INTERNAL_ERROR')).toBeInTheDocument();
    await save();
    expect(api.create).not.toHaveBeenCalled();

    fails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await ready();
    expect(screen.queryByText('INTERNAL_ERROR')).not.toBeInTheDocument();
  });

  it('says when there are no class categories to choose', async () => {
    masters.mockImplementation(async (list: MasterList) =>
      list.type === 'class-categories' ? [] : LISTS[list.type],
    );
    show(<InstitutionAddScreen />);
    expect(await screen.findByText('There are no class categories to choose from.')).toBeInTheDocument();
  });

  it('waits for the class categories, and reads them again after a failure', async () => {
    let fails = true;
    masters.mockImplementation(async (list: MasterList) => {
      if (list.type === 'class-categories' && fails) throw new ApiError(500, 'INTERNAL_ERROR', 'broken', 'r');
      return LISTS[list.type];
    });
    show(<InstitutionAddScreen />);
    expect(await banner()).toHaveTextContent('INTERNAL_ERROR');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    fails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await ready();
  });

  it.each([ADMIN, TEACHER])('is for Owners, not role %i', (role) => {
    signedIn.roleCode = role;
    show(<InstitutionAddScreen />);
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(masters).not.toHaveBeenCalled();
  });
});

describe('editing an Institution', () => {
  const ready = async () => {
    await screen.findByRole('checkbox', { name: 'Primary' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled'),
    );
  };

  it('keeps what was saved against a read that was already on its way', async () => {
    api.get.mockResolvedValue(institution({ version: 7 }));
    api.update.mockResolvedValue(institution({ version: 8 }));
    const client = show(<InstitutionEditScreen />);
    await ready();
    let arrive: (stored: Institution) => void = () => {};
    api.get.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    void client.invalidateQueries({ queryKey: ['school', 'institutions', 'i1'] });

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    await act(async () => arrive(institution({ version: 7 })));

    expect(client.getQueryData(['school', 'institutions', 'i1'])).toMatchObject({ version: 8 });
  });

  it('starts from what is stored, keeps the code, and sends the version it started from', async () => {
    api.get.mockResolvedValue(institution({ version: 7 }));
    api.update.mockResolvedValue(institution({ version: 8 }));
    show(<InstitutionEditScreen />);
    await ready();

    expect(box(/^Name/).value).toBe('Sri Vidya High School');
    expect(box(/^Code/)).toHaveAttribute('readonly');
    expect(
      screen.queryByText("Letters and digits. It can't be changed after saving."),
    ).not.toBeInTheDocument();
    // A category offered and since hidden stays, so that it can be kept.
    expect(screen.getByRole('checkbox', { name: 'High school' })).toBeChecked();
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'City' })).toHaveValue('blr'));
    expect(options('City')).toEqual(['Not set', 'Bengaluru']);

    await type(/^Name/, 'Sri Vidya School');
    await userEvent.clear(box('Email'));
    await save();

    expect(api.update).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({ version: 7, name: 'Sri Vidya School', email: null }),
    );
    expect(await screen.findByText('Institution saved')).toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith('/school/institutions/view?id=i1');
  });

  it('starts from a fresh read, not from what was read before', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['school', 'institutions', 'i1'], institution({ name: 'Old name' }));
    api.get.mockResolvedValue(institution({ version: 2, name: 'New name' }));
    show(<InstitutionEditScreen />, queryClient);
    await ready();
    expect(box(/^Name/).value).toBe('New name');
  });

  it('opens no form on an old copy when the fresh read fails', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['school', 'institutions', 'i1'], institution(), { updatedAt: 0 });
    api.get.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'broken', 'req-6'));
    show(<InstitutionEditScreen />, queryClient);
    expect(await banner()).toHaveTextContent('INTERNAL_ERROR');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();

    api.get.mockResolvedValue(institution({ version: 2 }));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await ready();
  });

  it('empties the state and the city when another country or state is chosen', async () => {
    api.get.mockResolvedValue(institution());
    show(<InstitutionEditScreen />);
    await ready();
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'State' }), 'tn');
    expect(screen.getByRole('combobox', { name: 'City' })).toHaveValue('');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Country' }), '');
    expect(screen.getByRole('combobox', { name: 'State' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'State' })).toBeDisabled();
  });

  it('keeps a place the lists no longer offer', async () => {
    api.get.mockResolvedValue(
      institution({
        address: { ...institution().address, cityId: 'gone' },
      }),
    );
    api.update.mockResolvedValue(institution());
    show(<InstitutionEditScreen />);
    await ready();
    await waitFor(() => expect(options('City')).toContain('No longer offered (kept)'));
    await save();
    expect(api.update.mock.calls[0]![1].address.cityId).toBe('gone');
  });

  it('starts again from what is stored after someone else saved first', async () => {
    api.get.mockResolvedValue(institution());
    api.update.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'stale', 'req-4'));
    show(<InstitutionEditScreen />);
    await ready();
    await type(/^Name/, 'Mine');
    await save();
    expect(await screen.findByText('VERSION_CONFLICT')).toBeInTheDocument();
    expect(box(/^Name/).value).toBe('Mine');

    api.get.mockResolvedValue(institution({ version: 2, name: 'Theirs' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(box(/^Name/).value).toBe('Theirs'));
    expect(box(/^Name/)).toHaveFocus();
    expect(screen.queryByText('VERSION_CONFLICT')).not.toBeInTheDocument();
  });

  it('keeps what was typed when the reload itself fails', async () => {
    api.get.mockResolvedValue(institution());
    api.update.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'stale', 'req-4'));
    show(<InstitutionEditScreen />);
    await ready();
    await type(/^Name/, 'Mine');
    await save();
    await screen.findByText('VERSION_CONFLICT');

    api.get.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'broken', 'req-6'));
    const reads = api.get.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(reads + 1));
    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(box(/^Name/).value).toBe('Mine');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
  });

  it('does not edit one that is gone from what was read before', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['school', 'institutions', 'i1'], institution());
    api.get.mockRejectedValue(notFound);
    show(<InstitutionEditScreen />, queryClient);
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('does not show one that is gone from what was read before', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(['school', 'institutions', 'i1'], institution(), { updatedAt: 0 });
    api.get.mockRejectedValue(notFound);
    show(<InstitutionScreen />, queryClient);
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByText('SVHS')).not.toBeInTheDocument();
  });

  it('reads the Institution again when the answer to a save is lost, and keeps what was typed', async () => {
    api.get.mockResolvedValue(institution());
    api.update.mockRejectedValue(ApiError.network(new TypeError('lost')));
    show(<InstitutionEditScreen />);
    await ready();
    await type(/^Name/, 'Mine');
    await save();

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(box(/^Name/).value).toBe('Mine');
  });

  it('says why a category in use cannot be dropped', async () => {
    api.get.mockResolvedValue(institution());
    api.update.mockRejectedValue(new ApiError(409, 'CATEGORY_IN_USE', 'in use', 'req-5'));
    show(<InstitutionEditScreen />);
    await ready();
    await save();
    expect(await screen.findByText('CATEGORY_IN_USE')).toBeInTheDocument();
    expect(await banner()).toHaveTextContent('Classes already use a category you unticked');
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
  });

  it('says one that is not there was not found', async () => {
    api.get.mockRejectedValue(notFound);
    show(<InstitutionEditScreen />);
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('is for Owners', () => {
    signedIn.roleCode = ADMIN;
    show(<InstitutionEditScreen />);
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('deactivating', () => {
  const ask = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate Institution' }));
    return screen.getByRole('dialog', { name: 'Deactivate Sri Vidya High School?' });
  };

  it('is offered to Owners alone', async () => {
    signedIn.roleCode = ADMIN;
    api.get.mockResolvedValue(institution());
    show(<InstitutionScreen />);
    await screen.findByRole('heading', { level: 1, name: 'Sri Vidya High School' });
    expect(screen.queryByRole('button', { name: 'Deactivate Institution' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('asks first, and does nothing when cancelled', async () => {
    api.get.mockResolvedValue(institution());
    show(<InstitutionScreen />);
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/school/institutions/edit?id=i1',
    );
    const dialog = await ask();
    expect(dialog).toHaveTextContent('It leaves your list');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.deactivate).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deactivates and returns to the list', async () => {
    api.get.mockResolvedValue(institution());
    api.deactivate.mockResolvedValue(null);
    show(<InstitutionScreen />);
    const dialog = await ask();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Institution' }));
    expect(api.deactivate).toHaveBeenCalledWith('i1');
    expect(await screen.findByText('Institution deactivated')).toBeInTheDocument();
    expect(router.replace).toHaveBeenCalledWith('/school/institutions');
  });

  it('takes it out of the list, reads the list again and does not read the closing page', async () => {
    const queryClient = newClient();
    queryClient.setQueryData(
      ['school', 'institutions'],
      [institution(), institution({ id: 'i2', name: 'Other' })],
    );
    api.get.mockResolvedValue(institution());
    api.deactivate.mockResolvedValue(null);
    const warned = vi.spyOn(console, 'warn');
    show(<InstitutionScreen />, queryClient);
    const dialog = await ask();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Institution' }));
    await screen.findByText('Institution deactivated');

    expect(queryClient.getQueryData(['school', 'institutions'])).toEqual([
      institution({ id: 'i2', name: 'Other' }),
    ]);
    expect(queryClient.getQueryState(['school', 'institutions'])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['school', 'institutions', 'i1'])?.isInvalidated).toBe(true);
    expect(api.get).toHaveBeenCalledTimes(1);
    // Said after the question has closed, so that it is read out.
    expect(warned).not.toHaveBeenCalled();
    warned.mockRestore();
  });

  it('shows one that is gone as gone when the answer is lost', async () => {
    api.get.mockResolvedValueOnce(institution()).mockRejectedValue(notFound);
    api.deactivate.mockRejectedValue(ApiError.network(new TypeError('lost')));
    show(<InstitutionScreen />);
    const dialog = await ask();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Institution' }));
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByText('SVHS')).not.toBeInTheDocument();
  });

  it('says why it failed, and forgets that when asked again', async () => {
    api.get.mockResolvedValue(institution());
    api.deactivate.mockRejectedValue(notFound);
    show(<InstitutionScreen />);
    let dialog = await ask();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Institution' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('could not be found');
    expect(router.replace).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    dialog = await ask();
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Institution' }));
    await waitFor(() => expect(api.deactivate).toHaveBeenCalledTimes(2));
  });
});

describe('the menu', () => {
  const t = ((word: string) => word) as unknown as Translate;
  const links = (role: number) =>
    schoolNavigation(t, role).flatMap((group) => group.items.map((i) => i.href));

  it.each([2, ADMIN])('has School setup for role %i', (role) => {
    expect(links(role)).toEqual(
      expect.arrayContaining(['/school/institutions', '/school/staff', '/school/students']),
    );
  });

  it.each([TEACHER, 5])('has none for role %i', (role) => {
    expect(links(role)).not.toContain('/school/institutions');
  });
});
