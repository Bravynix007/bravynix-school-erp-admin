import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { addDays, todayIst } from '@/lib/format/date';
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

let queryClient: QueryClient;

function show(screenOf: 'add' | 'edit') {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
  await type(/^Email/, 'meena@school.test', guardian(1));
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
          email: 'meena@school.test',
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
    expect(field(/^Email/, guardian(1))).toHaveAccessibleDescription('This field is required.');
    expect(field(/^Aadhaar number/)).toHaveAccessibleDescription(/not a valid Aadhaar number/);
    expect(api.create).not.toHaveBeenCalled();
    // The keyboard goes to the first of them.
    expect(document.activeElement).toBe(screen.getAllByLabelText(/^First name/)[0]);
  });

  it('asks for the login email of the primary guardian alone', async () => {
    await addForm();
    await fillRequired();
    await userEvent.click(screen.getByRole('button', { name: 'Add guardian' }));
    await type(/^First name/, 'Ravi', guardian(2));
    await userEvent.selectOptions(field(/^Relation/, guardian(2)), '1');
    await type(/^Mobile/, '9000000004', guardian(2));
    expect(field(/^Email/, guardian(1))).toHaveAttribute('aria-required', 'true');
    expect(field(/^Email/, guardian(2))).not.toHaveAttribute('aria-required', 'true');

    await userEvent.click(within(guardian(2)).getByRole('switch', { name: 'Primary guardian' }));
    expect(field(/^Email/, guardian(1))).not.toHaveAttribute('aria-required', 'true');
    await save();

    expect(field(/^Email/, guardian(2))).toHaveAccessibleDescription('This field is required.');
    expect(api.create).not.toHaveBeenCalled();
    await type(/^Email/, 'ravi@school.test', guardian(2));
    await userEvent.clear(field(/^Email/, guardian(1)));
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const [first, second] = api.create.mock.lastCall![0].guardians;
    expect(first).not.toHaveProperty('email', expect.anything());
    expect(second).toMatchObject({ email: 'ravi@school.test', isPrimary: true });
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
    expect(primary(2)).toHaveAttribute('aria-disabled', 'true');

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

  it('sends no section of the class that was left', async () => {
    await addForm();
    await fillRequired();
    await userEvent.selectOptions(field(/^Class/), 'c6');
    await save();

    expect(field(/^Section/)).toHaveAccessibleDescription('This field is required.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('says when the mobile number or the academic year is missing', async () => {
    await addForm();
    await fillRequired();
    await userEvent.clear(screen.getAllByLabelText(/^Mobile/)[0]!);
    await userEvent.selectOptions(field(/^Academic year/), '');
    await save();

    expect(screen.getAllByLabelText(/^Mobile/)[0]).toHaveAccessibleDescription('This field is required.');
    expect(field(/^Academic year/)).toHaveAccessibleDescription('This field is required.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each(['023456789012', '123456789012'])('refuses %s as an Aadhaar number', async (number) => {
    await addForm();
    await fillRequired();
    await type(/^Aadhaar number/, number);
    await save();

    expect(field(/^Aadhaar number/)).toHaveAccessibleDescription(/not a valid Aadhaar number/);
    expect(api.create).not.toHaveBeenCalled();
  });

  it('marks an emergency contact, and sends numbers without their spaces and dashes', async () => {
    await addForm();
    await fillRequired();
    await userEvent.type(screen.getAllByLabelText(/^Alternate/)[0]!, '90000-00 002');
    await userEvent.type(field(/^Alternate/, guardian(1)), '90000-00 004');
    await userEvent.click(within(guardian(1)).getByRole('switch', { name: 'Emergency contact' }));
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.lastCall![0]).toMatchObject({
      alternateNumber: '9000000002',
      guardians: [{ alternatePhone: '9000000004', isEmergencyContact: true }],
    });
  });

  it('sends no address and no identity when nothing of them is given', async () => {
    masters.mockImplementation(async (list: { type: string }) =>
      list.type === 'countries'
        ? [
            { id: 'in', name: 'India' },
            { id: 'np', name: 'Nepal' },
          ]
        : [],
    );
    show('add');
    await screen.findByRole('button', { name: 'Save' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled'),
    );
    await fillRequired();
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const sent = api.create.mock.lastCall![0] as object;
    expect(sent).not.toHaveProperty('address');
    expect(sent).not.toHaveProperty('identity');
  });

  it('does not send a photo that was taken off again', async () => {
    await addForm();
    await fillRequired();
    await userEvent.upload(field('Student photo'), new File(['jpg'], 'me.jpg', { type: 'image/jpeg' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove photo' }));
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.lastCall![0]).not.toHaveProperty('photoFileId');
  });

  it.each([
    ['the photo is on its way', true, () => upload.mockReturnValue(new Promise(() => {}))],
    ['the countries are not read', false, () => masters.mockReturnValue(new Promise(() => {}))],
  ])('does not save while %s', async (_, photo, hold) => {
    hold();
    show('add');
    await screen.findByRole('button', { name: 'Save' });
    await fillRequired();
    if (photo) {
      await userEvent.upload(field('Student photo'), new File(['jpg'], 'me.jpg', { type: 'image/jpeg' }));
    }

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    // A submit that does not come from the button is held back too.
    fireEvent.submit(button.closest('form')!);
    // Time enough for a save that was let through to be sent.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('says a refused phone under its number, when the whole of it is refused', async () => {
    api.create.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [
        ['mobile', 'Not a phone of that country.'],
        ['guardians[0].phone', 'This phone is used.'],
      ]),
    );
    await addForm();
    await fillRequired();
    await save();

    await waitFor(() =>
      expect(screen.getAllByLabelText(/^Mobile/)[0]).toHaveAccessibleDescription(
        'Not a phone of that country.',
      ),
    );
    expect(field(/^Mobile/, guardian(1))).toHaveAccessibleDescription('This phone is used.');
    expect(screen.queryByText('VALIDATION_FAILED')).toBeNull();
  });

  it('words an Aadhaar number the server finds wrong as the app does', async () => {
    api.create.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-1', [
        { field: 'identity.aadhaarNumber', code: 'INVALID_AADHAAR', message: 'as the server says' },
      ]),
    );
    await addForm();
    await fillRequired();
    await type(/^Aadhaar number/, '234567890123');
    await save();

    await waitFor(() =>
      expect(field(/^Aadhaar number/)).toHaveAccessibleDescription(/not a valid Aadhaar number/),
    );
  });

  it('takes no date of birth of today or later', async () => {
    await addForm();
    expect(field(/^Date of birth/)).toHaveAttribute('max', addDays(todayIst(), -1));
    expect(field(/^Date of birth/)).toHaveAttribute('min', '1900-01-01');
  });

  it('asks for a class first when there is no academic year', async () => {
    years.list.mockResolvedValue([]);
    show('add');

    expect(await screen.findByText('Set up a class first')).toBeInTheDocument();
  });

  it('says when the Institution is not there any more', async () => {
    years.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show('add');

    expect(await screen.findByText(/This Institution could not be found/)).toBeInTheDocument();
  });

  it('reads the classes again on Try again', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('add');

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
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

describe('an add form that is open', () => {
  const C7 = { id: 'c7', displayName: 'Class 7', sectionCount: 1 };
  const name = () => screen.getAllByLabelText<HTMLInputElement>(/^First name/)[0]!;

  /** A refused save, after which the classes and sections are read again and find what `change` says. */
  async function refusedThen(change: () => void) {
    api.create.mockRejectedValue(refused(409, 'ROLL_NUMBER_TAKEN'));
    await addForm();
    await fillRequired();
    change();
    await save();
    await waitFor(() => expect(classes.list).toHaveBeenCalledTimes(2));
    // What a read settles to is told to the screen on the next tick.
    await act(() => new Promise((resolve) => setTimeout(resolve)));
  }

  it('keeps what is typed while the sections of a class added meanwhile are read', async () => {
    let arrive = () => {};
    await refusedThen(() => {
      classes.list.mockResolvedValue([C7]);
      sections.list.mockImplementation(
        () => new Promise((resolve) => (arrive = () => resolve([{ id: 's7a', displayName: 'A' }]))),
      );
    });

    expect(name()).toHaveValue(' Asha ');
    await act(async () => arrive());
    expect(await within(field(/^Class/)).findByRole('option', { name: 'Class 7' })).toBeInTheDocument();
    expect(name()).toHaveValue(' Asha ');
  });

  it('keeps it when those sections cannot be read', async () => {
    await refusedThen(() => {
      classes.list.mockResolvedValue([C7]);
      sections.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    });

    expect(name()).toHaveValue(' Asha ');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('keeps it when the last section is gone', async () => {
    await refusedThen(() => classes.list.mockResolvedValue([]));

    expect(name()).toHaveValue(' Asha ');
    expect(screen.queryByText('Set up a class first')).toBeNull();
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

  it('clears the email, the date of birth and the country that are emptied', async () => {
    await form();
    await userEvent.clear(field(/^Student.s email/));
    await userEvent.clear(field(/^Date of birth/));
    await waitFor(() => expect(field(/^Country$/)).toHaveValue('in'));
    await userEvent.selectOptions(field(/^Country$/), '');
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.lastCall![1]).toMatchObject({
      contactEmail: null,
      dateOfBirth: null,
      address: { countryId: null, stateId: null, cityId: null },
    });
  });

  it('saves against what the form started from, so that another’s change is not written over', async () => {
    await form();
    await type(/^Nationality/, 'x');
    api.get.mockResolvedValue({ ...student, firstName: 'Other', version: 5 });
    await act(() => queryClient.invalidateQueries());
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.lastCall![1]).toMatchObject({ version: 4, firstName: 'Asha' });
  });

  it('keeps the form, and says so, when the record cannot be read again', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await form();
    await type(/^Nationality/, 'x');
    await save();
    await screen.findByRole('button', { name: 'Reload' });
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect(await screen.findByText(/^Could not refresh/)).toBeInTheDocument();
    expect(field(/^Nationality/)).toHaveValue('Indianx');
  });

  it('can be saved again after a refusal', async () => {
    api.update.mockRejectedValueOnce(refused(409, 'ADMISSION_NO_TAKEN'));
    await form();
    await save();
    await screen.findByText('Another student of this Institution has this Admission ID.');
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(2));
  });

  it('says of a student deactivated meanwhile that they are not found', async () => {
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await form();
    await save();

    expect(await screen.findByText(/This student could not be found/)).toBeInTheDocument();
    expect(screen.queryByText(/The Institution, year/)).toBeNull();
  });

  it('shows the profile what was saved, and reads the list again', async () => {
    const saved = { ...student, nationality: 'Nepali', version: 5 };
    api.update.mockResolvedValue(saved);
    await form();
    const read = vi.spyOn(queryClient, 'invalidateQueries');
    const set = vi.spyOn(queryClient, 'setQueryData');
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(set).toHaveBeenCalledWith(['school', 'students', 'one', 'st1'], saved);
    expect(read).toHaveBeenCalledWith({ queryKey: ['school', 'students'] });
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
