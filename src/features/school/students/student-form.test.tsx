import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { StudentAddScreen } from './student-add-screen';
import { StudentEditScreen } from './student-edit-screen';
import { createStudentsApi } from './students-api';
import type { Student } from './types';

const api = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn(), update: vi.fn(), list: vi.fn() }));
vi.mock('./students-api', async (original) => ({ ...(await original<object>()), studentsApi: api }));

const years = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));
const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: masters } }));

const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-picture', () => ({ uploadPhoto: upload }));
vi.mock('@/lib/files/use-file-link', () => ({
  useFileLink: (fileId: string | null) => (fileId ? `https://store.test/${fileId}.jpg` : undefined),
}));

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const student: Student = {
  id: 'st1',
  institutionId: 'i1',
  admissionNo: 'A-101',
  firstName: 'Asha',
  lastName: 'Rao',
  gender: 2,
  dateOfBirth: '2015-04-09',
  bloodGroup: 'B+',
  nationality: 'Indian',
  photoFileId: 'f9',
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
  placement: null,
  guardians: [],
  identity: { aadhaarMasked: null, birthCertificateNumber: null },
  isBlocked: false,
  status: 1,
  version: 4,
};

const refused = (status: number, code: string, fields: [string, string][] = []) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    fields.map(([field, message]) => ({ field, code: 'INVALID_VALUE', message })),
  );

function show(screenOf: 'add' | 'edit') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{screenOf === 'add' ? <StudentAddScreen /> : <StudentEditScreen />}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const field = (name: string | RegExp, within_: HTMLElement = document.body) =>
  within(within_).getByLabelText<HTMLInputElement>(name);
const guardian = (number: number) => screen.getByRole('group', { name: `Guardian ${number}` });
const type = (label: RegExp, value: string, scope?: HTMLElement) =>
  userEvent.type(field(label, scope), value);
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save' }));
/** As a browser reports a date field with only part of a date typed: no value, and bad input. */
const halfType = (input: HTMLInputElement) =>
  Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: true } });
/** The add form, once its lists are read. */
const addForm = async () => {
  show('add');
  await screen.findByRole('button', { name: 'Save' });
  await waitFor(() => expect(field(/^Country$/)).toHaveValue('in'));
};
const fillRequired = async () => {
  // The student's own fields come before those of the guardians.
  await userEvent.type(screen.getAllByLabelText(/^First name/)[0]!, ' Asha ');
  await userEvent.type(screen.getAllByLabelText(/^Mobile/)[0]!, '90000 00001');
  await userEvent.selectOptions(field(/^Class/), 'c5');
  await userEvent.selectOptions(field(/^Section/), 's5a');
  await type(/^Roll number/, '12');
  await type(/^First name/, 'Meena', guardian(1));
  await userEvent.selectOptions(field(/^Relation/, guardian(1)), '2');
  await type(/^Mobile/, '9000000003', guardian(1));
};

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/students/new?institution=i1');
  URL.createObjectURL = vi.fn(() => 'blob:chosen');
  URL.revokeObjectURL = vi.fn();
  years.list.mockResolvedValue([
    { id: 'y0', name: '2025-26', isCurrent: false },
    { id: 'y1', name: '2026-27', isCurrent: true },
  ]);
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 1 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
  ]);
  sections.list.mockImplementation(async (classId: string) =>
    classId === 'c5' ? [{ id: 's5a', displayName: 'A' }] : [{ id: 's6b', displayName: 'B' }],
  );
  masters.mockImplementation(async (list: { type: string }) => {
    if (list.type === 'countries') return [{ id: 'in', name: 'India' }];
    if (list.type === 'states') return [{ id: 'ka', name: 'Karnataka' }];
    return [{ id: 'blr', name: 'Bengaluru' }];
  });
  upload.mockResolvedValue('f7');
  api.get.mockResolvedValue(student);
  api.create.mockResolvedValue({ data: student, warnings: [] });
  api.update.mockResolvedValue(student);
});

describe('adding a student', () => {
  it('starts in the current year, and sends only what was given', async () => {
    api.create.mockResolvedValue({ data: student, warnings: ['SECTION_OVER_CAPACITY', 'SOMETHING_NEW'] });
    await addForm();
    expect(field(/^Academic year/)).toHaveValue('y1');
    await fillRequired();
    await type(/^Aadhaar number/, '2345 6789-0123');
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/students'));
    expect(api.create).toHaveBeenCalledExactlyOnceWith({
      institutionId: 'i1',
      firstName: 'Asha',
      mobile: { countryCode: '91', number: '9000000001' },
      address: { countryId: 'in' },
      enrolment: { academicYearId: 'y1', classId: 'c5', sectionId: 's5a', rollNumber: '12' },
      guardians: [
        {
          firstName: 'Meena',
          relation: 2,
          phone: { countryCode: '91', number: '9000000003' },
          isPrimary: true,
          isEmergencyContact: false,
        },
      ],
      identity: { aadhaarNumber: '234567890123' },
    });
    expect(
      await screen.findByText('Asha Rao added The section is now over its capacity.'),
    ).toBeInTheDocument();
  });

  it('asks for what is required before anything is sent', async () => {
    await addForm();
    await type(/^Aadhaar number/, '1234');
    await save();

    for (const label of [/^First name/, /^Class/, /^Section/, /^Roll number/]) {
      expect(screen.getAllByLabelText(label)[0]).toHaveAccessibleDescription('This field is required.');
    }
    expect(field(/^Relation/, guardian(1))).toHaveAccessibleDescription('This field is required.');
    expect(field(/^Aadhaar number/)).toHaveAccessibleDescription(/not a valid Aadhaar number/);
    expect(api.create).not.toHaveBeenCalled();
    // The keyboard goes to the first of them.
    expect(document.activeElement).toBe(screen.getAllByLabelText(/^First name/)[0]);
  });

  it('does not save a date typed in part as no date', async () => {
    await addForm();
    await fillRequired();
    halfType(field(/^Date of birth/));
    halfType(field(/^Admission date/));
    await save();

    for (const label of [/^Date of birth/, /^Admission date/]) {
      expect(field(label)).toHaveAccessibleDescription('Complete the date, or clear the field.');
    }
    expect(api.create).not.toHaveBeenCalled();
  });

  it('reads the classes again after adding, for their count of students', async () => {
    await addForm();
    await fillRequired();
    await save();

    await waitFor(() => expect(classes.list).toHaveBeenCalledTimes(2));
    expect(sections.list.mock.calls.length).toBeGreaterThan(2);
  });

  it('goes back to the list as it was, on Cancel and after saving', async () => {
    window.history.replaceState(null, '', '/school/students/new?q=as&page=2&institution=i1');
    await addForm();
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      '/school/students?q=as&page=2',
    );
    await fillRequired();
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/students?q=as&page=2'));
  });

  it('lets a section go when another class is chosen', async () => {
    await addForm();
    await userEvent.selectOptions(field(/^Class/), 'c5');
    await userEvent.selectOptions(field(/^Section/), 's5a');
    await userEvent.selectOptions(field(/^Class/), 'c6');

    expect(field(/^Section/)).toHaveValue('');
    expect(within(field(/^Section/)).queryByRole('option', { name: 'Class 5 · A' })).toBeNull();
  });

  it('keeps one to five guardians with one of them primary', async () => {
    await addForm();
    const primary = (number: number) =>
      within(guardian(number)).getByRole('switch', { name: 'Primary guardian' });
    expect(screen.queryByRole('button', { name: /Remove guardian/ })).toBeNull();
    const add = screen.getByRole('button', { name: 'Add guardian' });

    await userEvent.click(add);
    expect(document.activeElement).toBe(field(/^First name/, guardian(2)));
    await userEvent.click(primary(2));
    expect(primary(1)).not.toBeChecked();
    expect(primary(2)).toBeChecked();
    // The primary one is not switched off; another is chosen instead.
    await userEvent.click(primary(2));
    expect(primary(2)).toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'Remove guardian 2' }));
    expect(primary(1)).toBeChecked();
    expect(document.activeElement).toBe(add);

    for (let i = 0; i < 5; i += 1) await userEvent.click(add);
    expect(screen.getAllByRole('group', { name: /^Guardian/ })).toHaveLength(5);
    expect(add).toHaveAttribute('aria-disabled', 'true');
  });

  it('says a refused guardian field under the row it was about, after rows are removed', async () => {
    api.create.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [['guardians[1].email', 'This email is already used.']]),
    );
    await addForm();
    await fillRequired();
    await userEvent.click(screen.getByRole('button', { name: 'Add guardian' }));
    await type(/^First name/, 'Ravi', guardian(2));
    await userEvent.selectOptions(field(/^Relation/, guardian(2)), '1');
    await type(/^Mobile/, '9000000004', guardian(2));
    await save();

    await waitFor(() =>
      expect(field(/^Email/, guardian(2))).toHaveAccessibleDescription('This email is already used.'),
    );
    expect(screen.queryByText('VALIDATION_FAILED')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Remove guardian 1' }));

    expect(field(/^Email/, guardian(1))).toHaveAccessibleDescription('This email is already used.');
    await userEvent.type(field(/^Email/, guardian(1)), 'x');
    expect(field(/^Email/, guardian(1))).not.toHaveAccessibleDescription('This email is already used.');
  });

  it.each([
    ['ADMISSION_NO_TAKEN', 'Another student of this Institution has this Admission ID.'],
    ['ROLL_NUMBER_TAKEN', 'Another student in this section has this roll number.'],
    ['ROLE_CONFLICT', /platform account, which can't also be a parent/],
    ['NOT_FOUND', /The Institution, year, class, section or photo could not be found/],
  ])('says %s in the app’s words, and can be tried again', async (code, words) => {
    api.create.mockRejectedValueOnce(refused(409, code));
    await addForm();
    await fillRequired();
    await save();

    expect(await screen.findByText(words)).toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
  });

  it('sends the photo chosen, once it has arrived', async () => {
    let arrive = (_id: string) => {};
    upload.mockReturnValue(new Promise<string>((resolve) => (arrive = resolve)));
    await addForm();
    await fillRequired();
    const picture = new File(['jpg'], 'me.jpg', { type: 'image/jpeg' });
    await userEvent.upload(field('Student photo'), picture);

    expect(screen.getByText('Wait for the photo to finish sending.')).toBeInTheDocument();
    await save();
    expect(api.create).not.toHaveBeenCalled();

    arrive('f7');
    expect(await screen.findByRole('button', { name: 'Change photo' })).toBeInTheDocument();
    expect(upload).toHaveBeenCalledWith({ purpose: 3, institutionId: 'i1' }, picture);
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.lastCall![0]).toMatchObject({ photoFileId: 'f7' });
  });

  it('lets the chosen photo be taken off, and says why one was refused', async () => {
    await addForm();
    await userEvent.upload(field('Student photo'), new File(['jpg'], 'me.jpg', { type: 'image/jpeg' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
    expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add photo' })).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:chosen');

    upload.mockRejectedValueOnce(new ApiError(413, 'FILE_TOO_LARGE', 'large', 'req-1'));
    await userEvent.upload(field('Student photo'), new File(['jpg'], 'me.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText(/This file is larger than 5 MB/)).toBeInTheDocument();
  });

  it('asks for a class to be set up first', async () => {
    classes.list.mockResolvedValue([]);
    show('add');

    expect(await screen.findByText('Set up a class first')).toBeInTheDocument();
  });

  it('offers another try when the years cannot be read', async () => {
    years.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('add');

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('says so of an address that names no Institution', async () => {
    window.history.replaceState(null, '', '/school/students/new');
    show('add');

    expect(await screen.findByText(/This Institution could not be found/)).toBeInTheDocument();
    expect(years.list).not.toHaveBeenCalled();
  });
});

describe('editing a student', () => {
  beforeEach(() => window.history.replaceState(null, '', '/school/students/edit?id=st1'));
  const form = async () => {
    show('edit');
    await screen.findByRole('button', { name: 'Save' });
  };

  it('starts from the record, and clears what is emptied', async () => {
    await form();
    expect(field(/^First name/)).toHaveValue('Asha');
    expect(field(/^Date of birth/)).toHaveValue('2015-04-09');
    expect(screen.getByText('A photo is saved. Choose another to replace it.')).toBeInTheDocument();
    // A saved photo is removed on the profile, and the class and guardians change there too.
    expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();
    expect(screen.queryByLabelText(/^Roll number/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add guardian' })).toBeNull();

    await userEvent.clear(field(/^Last name/));
    await userEvent.clear(field(/^Admission ID/));
    await userEvent.clear(field(/^Admission date/));
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/students/view?id=st1'));
    expect(api.update).toHaveBeenCalledExactlyOnceWith('st1', {
      version: 4,
      firstName: 'Asha',
      lastName: null,
      gender: 2,
      dateOfBirth: '2015-04-09',
      bloodGroup: 'B+',
      nationality: 'Indian',
      mobile: { countryCode: '91', number: '9000000001' },
      alternateNumber: '9000000002',
      address: {
        line1: '12 Temple Road',
        line2: null,
        pincode: '560001',
        countryId: 'in',
        stateId: 'ka',
        cityId: 'blr',
      },
      admissionNo: null,
      admissionDate: null,
      contactEmail: 'asha@school.test',
    });
    expect(await screen.findByText('Asha Rao saved')).toBeInTheDocument();
  });

  it('starts again from what is stored after someone else saved first', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await form();
    await type(/^Nationality/, 'x');
    api.get.mockResolvedValue({ ...student, nationality: 'Nepali', version: 5 });
    await save();

    await userEvent.click(await screen.findByRole('button', { name: 'Reload' }));

    await waitFor(() => expect(field(/^Nationality/)).toHaveValue('Nepali'));
    expect(document.activeElement).toBe(field(/^First name/));
  });

  it('does not edit a deactivated student', async () => {
    api.get.mockResolvedValue({ ...student, status: 0 });
    show('edit');

    expect(await screen.findByText(/This student could not be found/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('says when the student cannot be found', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show('edit');

    expect(await screen.findByText(/This student could not be found/)).toBeInTheDocument();
  });
});

describe('the writes', () => {
  it('answer with the looks the server asked for', async () => {
    const request = vi.fn().mockResolvedValue({ data: student, meta: { warnings: ['X'] } });
    const data = vi.fn().mockResolvedValue(student);
    const students = createStudentsApi({ request, data } as unknown as ApiClient);

    expect(await students.create({} as never)).toEqual({ data: student, warnings: ['X'] });
    expect(request).toHaveBeenCalledWith('students', { method: 'POST', body: {} });

    request.mockResolvedValue({ data: student, meta: null });
    expect((await students.create({} as never)).warnings).toEqual([]);

    await students.update('st1', { version: 4 } as never);
    expect(data).toHaveBeenCalledWith('students/st1', { method: 'PATCH', body: { version: 4 } });
  });
});
