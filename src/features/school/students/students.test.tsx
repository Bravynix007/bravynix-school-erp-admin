import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as ClientModule from '@/lib/api/client';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { StudentScreen } from './student-screen';
import { createStudentsApi } from './students-api';
import { StudentsScreen } from './students-screen';
import type { Student, StudentSummary } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));
vi.mock('./students-api', async (original) => ({ ...(await original<object>()), studentsApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

const years = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));

const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));

const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: masters } }));

/** The links to private files, such as photos. */
const fileLink = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (original) => ({
  ...(await original<typeof ClientModule>()),
  api: { data: fileLink },
}));

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } },
  }),
}));

const school = { id: 'i1', name: 'Sri Vidya High School' };
const other = { id: 'i2', name: 'Sri Vidya College' };

function summary(overrides: Partial<StudentSummary> = {}): StudentSummary {
  return {
    id: 'st1',
    institutionId: 'i1',
    admissionNo: 'A-101',
    firstName: 'Asha',
    lastName: 'Rao',
    photoFileId: null,
    placement: {
      academicYearId: 'y1',
      classId: 'c5',
      sectionId: 's5a',
      rollNumber: '12',
      startDate: '2026-06-01',
    },
    isBlocked: false,
    ...overrides,
  };
}

const ravi = summary({
  id: 'st2',
  admissionNo: null,
  firstName: 'Ravi',
  lastName: null,
  photoFileId: 'f9',
  placement: {
    academicYearId: 'y1',
    classId: 'c5',
    sectionId: 'gone',
    rollNumber: '13',
    startDate: '2026-06-01',
  },
  isBlocked: true,
});

const page = (items: StudentSummary[], totalItems = items.length) => ({
  items,
  meta: { page: 1, limit: 20, totalItems, totalPages: Math.ceil(totalItems / 20) },
});

function student(overrides: Partial<Student> = {}): Student {
  return {
    ...summary(),
    gender: 2,
    dateOfBirth: '2015-04-09',
    bloodGroup: 'B+',
    nationality: 'Indian',
    admissionDate: '2021-06-01',
    contactEmail: 'asha@school.test',
    mobile: { countryCode: '91', number: '9000000001' },
    alternateNumber: '9000000002',
    address: {
      line1: '12 Temple Road',
      line2: null,
      countryId: 'in',
      stateId: 'ka',
      cityId: 'blr',
      pincode: '560001',
    },
    guardians: [
      {
        id: 'g1',
        firstName: 'Meena',
        lastName: 'Rao',
        relation: 2,
        phone: { countryCode: '91', number: '9000000003' },
        alternatePhone: null,
        email: 'meena@school.test',
        occupation: 'Teacher',
        isPrimary: true,
        isEmergencyContact: true,
      },
    ],
    identity: { aadhaarMasked: 'XXXX XXXX 1234', birthCertificateNumber: null },
    status: 1,
    version: 4,
    ...overrides,
  };
}

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

function show(screenOf: 'list' | 'one' = 'list') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{screenOf === 'list' ? <StudentsScreen /> : <StudentScreen />}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const table = () => screen.findByRole('table', { name: 'Students' });
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const filter = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
/** Once the choices of a filter are read. */
const choose = async (name: string, option: string) => {
  await within(filter(name)).findByRole('option', { name: option });
  await userEvent.selectOptions(filter(name), option);
};
const asked = () => api.list.mock.lastCall![0] as Record<string, unknown>;

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/school/students');
  signedIn.roleCode = 3;
  institutions.list.mockResolvedValue([school]);
  years.list.mockResolvedValue([
    { id: 'y1', name: '2026-27' },
    { id: 'y0', name: '2025-26' },
  ]);
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 1 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
    { id: 'c7', displayName: 'Class 7', sectionCount: 0 },
  ]);
  sections.list.mockImplementation(async (classId: string) =>
    classId === 'c5' ? [{ id: 's5a', displayName: 'A' }] : [{ id: 's6b', displayName: 'B' }],
  );
  masters.mockImplementation(async (list: { type: string }) => {
    if (list.type === 'countries') return [{ id: 'in', name: 'India' }];
    if (list.type === 'states') return [{ id: 'ka', name: 'Karnataka' }];
    return [{ id: 'blr', name: 'Bengaluru' }];
  });
  fileLink.mockResolvedValue({ url: 'https://store.test/photo.jpg' });
  api.list.mockResolvedValue(page([summary(), ravi]));
  api.get.mockResolvedValue(student());
});

describe('the list', () => {
  it('shows each student with their place, roll number and ID', async () => {
    show();
    await table();

    const [asha, second] = rows();
    expect(asha).toHaveTextContent('Asha Rao');
    await waitFor(() => expect(asha).toHaveTextContent('Class 5 · A'));
    expect(asha).toHaveTextContent('12');
    expect(asha).toHaveTextContent('A-101');
    expect(asha).not.toHaveTextContent('Blocked');
    // A section that is no longer offered has no name, and neither has a missing Admission ID.
    expect(second).toHaveTextContent('Ravi');
    expect(second).toHaveTextContent('Blocked');
    expect(second).not.toHaveTextContent('Class 5');
    expect(screen.getByText('2 students')).toBeInTheDocument();
    expect(asked()).toEqual({
      institutionId: 'i1',
      page: 1,
      limit: 20,
      q: '',
      academicYearId: '',
      classId: '',
      sectionId: '',
    });
  });

  it('reads the photo of a student who has one', async () => {
    const { container } = show();
    await table();

    await waitFor(() =>
      expect(container.querySelector('img')).toHaveAttribute('src', 'https://store.test/photo.jpg'),
    );
    expect(fileLink).toHaveBeenCalledExactlyOnceWith('files/f9/download');
  });

  it('opens the profile of a row', async () => {
    show();
    await table();

    await userEvent.click(screen.getByRole('button', { name: /Asha Rao/ }));

    expect(router.push).toHaveBeenCalledWith('/school/students/view?id=st1');
  });

  it('offers to add a student to the Institution on screen', async () => {
    show();

    expect(await screen.findByRole('link', { name: 'Add student' })).toHaveAttribute(
      'href',
      '/school/students/new?institution=i1',
    );
  });

  it('tells the add form what the list is narrowed to, to come back to', async () => {
    window.history.replaceState(null, '', '/school/students?q=as&year=y1');
    show();

    expect(await screen.findByRole('link', { name: 'Add student' })).toHaveAttribute(
      'href',
      '/school/students/new?q=as&year=y1&institution=i1',
    );
  });

  it('is for Owners and Institution Admins', async () => {
    signedIn.roleCode = 4;
    show();

    expect(await screen.findByText("You don't have access to this.")).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('searches, and says when nothing matches', async () => {
    api.list.mockResolvedValue(page([]));
    show();
    expect(await screen.findByText('No students yet')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or ID' }), 'zz');

    expect(await screen.findByText('No students match "zz"')).toBeInTheDocument();
    expect(asked()).toMatchObject({ q: 'zz', page: 1 });
    expect(window.location.search).toContain('q=zz');
  });

  it('narrows by year, class and section, which never disagree', async () => {
    show();
    await table();

    await choose('Year', '2025-26');
    await choose('Section', 'Class 6 · B');

    // The section says its class.
    expect(filter('Class')).toHaveValue('c6');
    await waitFor(() =>
      expect(asked()).toMatchObject({ academicYearId: 'y0', classId: 'c6', sectionId: 's6b' }),
    );
    expect(window.location.search).toBe('?year=y0&section=s6b&class=c6');
    // A class without sections is not offered, and the sections are those of the class chosen.
    expect(within(filter('Class')).queryByRole('option', { name: 'Class 7' })).toBeNull();
    expect(within(filter('Section')).queryByRole('option', { name: 'Class 5 · A' })).toBeNull();

    // A section of another class does not belong to the class chosen.
    await choose('Class', 'Class 5');

    expect(filter('Section')).toHaveValue('');
    await waitFor(() => expect(asked()).toMatchObject({ classId: 'c5', sectionId: '' }));
  });

  it('says when nothing is in the selection, and clears the filters', async () => {
    api.list.mockImplementation(async (query: { classId: string }) =>
      query.classId ? page([]) : page([summary()]),
    );
    show();
    await table();

    await choose('Class', 'Class 6');
    expect(await screen.findByText('No students in this selection')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(await table()).toHaveTextContent('Asha Rao');
    expect(filter('Class')).toHaveValue('');
  });

  it('opens with what the address says, leaving out what is not offered', async () => {
    window.history.replaceState(null, '', '/school/students?page=2&year=y0&class=nobody&q=as');
    api.list.mockResolvedValue(page([summary()], 21));
    show();
    await table();

    await waitFor(() =>
      expect(asked()).toMatchObject({ page: 2, q: 'as', academicYearId: 'y0', classId: '' }),
    );
    expect(filter('Year')).toHaveValue('y0');
    expect(screen.getByRole('searchbox')).toHaveValue('as');
  });

  it('pages through the students', async () => {
    api.list.mockResolvedValue(page([summary()], 41));
    show();
    await table();

    const pages = screen.getByRole('navigation', { name: 'Pages' });
    expect(pages).toHaveTextContent('Showing 1 to 20 of 41');
    expect(pages).toHaveTextContent('Page 1 of 3');
    await userEvent.click(within(pages).getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(asked()).toMatchObject({ page: 2 }));
  });

  it('keeps the keyboard when the next page cannot be read', async () => {
    api.list.mockImplementation(async (query: { page: number }) => {
      if (query.page === 2) throw refused(500, 'INTERNAL_ERROR');
      return page([summary()], 41);
    });
    show();
    await table();

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(document.activeElement).toContainElement(again);
  });

  it('goes back to the last page when the one asked for is gone', async () => {
    window.history.replaceState(null, '', '/school/students?page=4');
    api.list.mockImplementation(async (query: { page: number }) =>
      query.page > 2 ? page([], 21) : page([summary()], 21),
    );
    show();

    expect(await table()).toHaveTextContent('Asha Rao');
    expect(asked()).toMatchObject({ page: 2 });
  });

  it('forgets the search and filters when another Institution is chosen', async () => {
    institutions.list.mockResolvedValue([school, other]);
    show();
    await table();
    await choose('Year', '2025-26');
    await userEvent.type(screen.getByRole('searchbox'), 'as');
    await waitFor(() => expect(asked()).toMatchObject({ q: 'as' }));

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');

    await waitFor(() =>
      expect(asked()).toMatchObject({ institutionId: 'i2', q: '', academicYearId: '', page: 1 }),
    );
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(window.location.search).toBe('');
  });

  it('offers another try after a failed read', async () => {
    api.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await table()).toHaveTextContent('Asha Rao');
  });

  it('reads the Institutions again when the one asked about is gone', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();

    expect(await screen.findByText(/This Institution could not be found/)).toBeInTheDocument();
    await waitFor(() => expect(institutions.list).toHaveBeenCalledTimes(2));
  });

  it('lists the students when the filters cannot be read, and reads them again on request', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    expect(await table()).toHaveTextContent('Asha Rao');

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(rows()[0]).toHaveTextContent('Class 5 · A'));
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('one student', () => {
  beforeEach(() => window.history.replaceState(null, '', '/school/students/view?id=st1'));

  it('shows who they are, where they sit, how to reach them and their guardians', async () => {
    show('one');

    expect(await screen.findByRole('heading', { level: 1, name: 'Asha Rao' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('st1');
    expect(screen.getByText('ID A-101')).toBeInTheDocument();
    expect(await screen.findByText('Class 5 · A · Roll 12')).toBeInTheDocument();
    for (const value of [
      '01-06-2021',
      'Female',
      '09-04-2015',
      'B+',
      'Indian',
      'asha@school.test',
      '+91 9000000001',
      '9000000002',
      'XXXX XXXX 1234',
      'Not set',
    ]) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    await waitFor(() =>
      expect(screen.getByText(/12 Temple Road/).textContent).toBe(
        '12 Temple Road\nBengaluru, Karnataka, India\n560001',
      ),
    );
    const guardian = screen.getByRole('heading', { name: 'Meena Rao' }).closest('li')!;
    for (const value of ['Mother', '+91 9000000003', 'meena@school.test', 'Teacher']) {
      expect(within(guardian).getByText(value)).toBeInTheDocument();
    }
    expect(within(guardian).getByText('Primary guardian')).toBeInTheDocument();
    expect(within(guardian).getByText('Emergency contact')).toBeInTheDocument();
    expect(screen.queryByText('Deactivated')).toBeNull();
    expect(screen.queryByText('Blocked')).toBeNull();
    expect(screen.getByRole('link', { name: 'Students' })).toHaveAttribute('href', '/school/students');
    expect(screen.getByRole('link', { name: 'Edit student' })).toHaveAttribute(
      'href',
      '/school/students/edit?id=st1',
    );
  });

  it('says when a student is deactivated, blocked and without contact details', async () => {
    api.get.mockResolvedValue(
      student({
        status: 0,
        isBlocked: true,
        placement: null,
        contactEmail: null,
        mobile: null,
        alternateNumber: null,
        address: {
          line1: null,
          line2: null,
          countryId: null,
          stateId: null,
          cityId: null,
          pincode: null,
        },
      }),
    );
    show('one');

    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit student' })).toBeNull();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText(/No contact details are recorded/)).toBeInTheDocument();
    expect(screen.queryByText(/Roll/)).toBeNull();
    expect(masters).not.toHaveBeenCalled();
  });

  it('says when the student cannot be found', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show('one');

    expect(await screen.findByText('This student could not be found.')).toBeInTheDocument();
  });

  it('says so of an address that names none', async () => {
    window.history.replaceState(null, '', '/school/students/view');
    show('one');

    expect(await screen.findByText('This student could not be found.')).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('the students calls', () => {
  it('send only what narrows the list, and a search from two letters', async () => {
    const request = vi.fn().mockResolvedValue({ data: [], meta: { page: 1, totalItems: 0 } });
    const students = createStudentsApi({ request, data: request } as unknown as ApiClient);
    const all = { institutionId: 'i1', page: 1, limit: 20, academicYearId: '', classId: '', sectionId: '' };

    await students.list({ ...all, q: ' a ' });
    expect(request.mock.lastCall![1]).toEqual({
      query: { institutionId: 'i1', page: 1, limit: 20, q: undefined },
    });

    await students.list({ ...all, q: ' as ', classId: 'c5' });
    expect(request.mock.lastCall![1]).toMatchObject({ query: { q: 'as', classId: 'c5' } });

    await students.get('st/1');
    expect(request.mock.lastCall![0]).toBe('students/st%2F1');
  });
});
