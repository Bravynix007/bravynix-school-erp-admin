import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { member } from '@/test/staff';
import { inEnglish, WordsProvider } from '@/words/words';
import { StaffAddScreen } from './staff-add-screen';
import { createStaffApi } from './staff-api';
import { StaffEditScreen } from './staff-edit-screen';
import { newStaff, staffValues } from './staff-values';

const api = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn(), update: vi.fn(), list: vi.fn() }));
vi.mock('./staff-api', async (original) => ({ ...(await original<object>()), staffApi: api }));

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

const refused = (status: number, code: string, fields: [string, string][] = []) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    fields.map(([field, message]) => ({ field, code: 'INVALID_VALUE', message })),
  );

function show(
  screenOf: 'add' | 'edit',
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  if (screenOf === 'edit') window.history.replaceState(null, '', '/school/staff/edit?id=m1');
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{screenOf === 'add' ? <StaffAddScreen /> : <StaffEditScreen />}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const field = (name: string | RegExp, scope: HTMLElement = document.body) =>
  within(scope).getByLabelText<HTMLInputElement>(name);
const row = (name: string) => screen.getByRole('group', { name });
const type = (label: RegExp, value: string, scope?: HTMLElement) =>
  userEvent.type(field(label, scope), value);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const save = () => press('Save');
/** A form, once its lists are read. */
const opened = async (screenOf: 'add' | 'edit') => {
  show(screenOf);
  await screen.findByRole('button', { name: 'Save' });
  await waitFor(() => expect(field(/^Country$/)).toHaveValue('in'));
};
const fillRequired = async () => {
  await type(/^First name/, ' Meera ');
  await type(/^Email/, ' meera@staff.test ');
  await type(/^Mobile/, '90000 00011');
  await userEvent.selectOptions(field(/^Category/), 'cat1');
};
/** What the last save sent. */
const sent = () => api.update.mock.lastCall![1];
const saved = () => waitFor(() => expect(api.update).toHaveBeenCalled());
const required = 'This field is required.';

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/staff/new?institution=i1&q=me');
  URL.createObjectURL = vi.fn(() => 'blob:chosen');
  URL.revokeObjectURL = vi.fn();
  masters.mockImplementation(async (list: { type: string }) => {
    if (list.type === 'designations') return [{ id: 'd1', name: 'Senior Teacher' }];
    if (list.type === 'class-categories') return [{ id: 'cat1', name: 'High School' }];
    if (list.type === 'countries') return [{ id: 'in', name: 'India' }];
    if (list.type === 'states') return [{ id: 'ka', name: 'Karnataka' }];
    return [{ id: 'blr', name: 'Bengaluru' }];
  });
  upload.mockResolvedValue('f7');
  api.get.mockResolvedValue(member());
  api.create.mockResolvedValue(member());
  api.update.mockResolvedValue(member());
});

describe('adding staff', () => {
  it('sends only what was given, and returns to the list as it was', async () => {
    await opened('add');
    await fillRequired();
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/staff?q=me'));
    expect(api.create).toHaveBeenCalledExactlyOnceWith({
      homeInstitutionId: 'i1',
      email: 'meera@staff.test',
      firstName: 'Meera',
      classCategoryId: 'cat1',
      mobile: { countryCode: '91', number: '9000000011' },
      address: { countryId: 'in' },
      educations: [],
      emergencyContacts: [],
    });
    expect(screen.getByText('Staff saved')).toBeInTheDocument();
  });

  it('sends the work, the degrees and the contacts as typed', async () => {
    await opened('add');
    await fillRequired();
    await type(/^Employee ID/, ' T-12 ');
    await userEvent.selectOptions(field(/^Designation/), 'd1');
    await userEvent.selectOptions(field(/^Employment type/), '2');
    await type(/^Joining date/, '2020-06-01');
    await press('Add education');
    await type(/^Degree/, ' B.Ed ', row('Education 1'));
    await type(/^Specialization/, 'Mathematics', row('Education 1'));
    // Digits alone, and four of them.
    await type(/^Year of passing/, '2a0-1 23', row('Education 1'));
    await press('Add emergency contact');
    await type(/^Name/, ' Arun ', row('Contact 1'));
    await type(/^Relation/, 'Brother', row('Contact 1'));
    await type(/^Phone number/, '90000 00013', row('Contact 1'));
    await type(/^Alternate number/, '90000-00014', row('Contact 1'));
    await userEvent.click(within(row('Contact 1')).getByRole('switch', { name: 'Primary' }));
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.lastCall![0]).toMatchObject({
      employeeCode: 'T-12',
      designationId: 'd1',
      employmentType: 2,
      joiningDate: '2020-06-01',
      educations: [{ degree: 'B.Ed', specialization: 'Mathematics', yearOfPassing: 2012 }],
      emergencyContacts: [
        {
          contactName: 'Arun',
          relation: 'Brother',
          phone: { countryCode: '91', number: '9000000013' },
          alternateNumber: '9000000014',
          isPrimary: true,
        },
      ],
    });
  });

  it('asks for what is required, in the rows too, before anything is sent', async () => {
    await opened('add');
    await press('Add education');
    await press('Add emergency contact');
    await save();

    for (const label of [/^First name/, /^Email/, /^Mobile/, /^Category/]) {
      expect(field(label)).toHaveAccessibleDescription(expect.stringContaining(required));
    }
    expect(field(/^Degree/, row('Education 1'))).toHaveAccessibleDescription(required);
    expect(field(/^Name/, row('Contact 1'))).toHaveAccessibleDescription(required);
    expect(field(/^Phone number/, row('Contact 1'))).toHaveAccessibleDescription(required);
    expect(api.create).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field(/^First name/));
  });

  it('sends no address when nothing of one is given', async () => {
    const lists = masters.getMockImplementation()!;
    masters.mockImplementation(async (list: { type: string }) =>
      list.type === 'countries'
        ? [
            { id: 'in', name: 'India' },
            { id: 'np', name: 'Nepal' },
          ]
        : lists(list),
    );
    show('add');
    await screen.findByRole('button', { name: 'Save' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save' })).not.toHaveAttribute('aria-disabled'),
    );
    await fillRequired();
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.lastCall![0]).not.toHaveProperty('address');
  });

  it('does not save a date typed in part as no date', async () => {
    await opened('add');
    await fillRequired();
    Object.defineProperty(field(/^Joining date/), 'validity', {
      configurable: true,
      value: { badInput: true },
    });
    await save();

    expect(field(/^Joining date/)).toHaveAccessibleDescription('Complete the date, or clear the field.');
    expect(api.create).not.toHaveBeenCalled();
    for (const label of [/^Joining date/, /^Resignation date/]) {
      expect(field(label)).toHaveAttribute('min', '1950-01-01');
    }
  });

  it('waits for a photo on its way, however the form is submitted', async () => {
    upload.mockReturnValue(new Promise(() => {}));
    await opened('add');
    await fillRequired();
    await userEvent.upload(field('Staff photo'), new File(['x'], 'me.jpg', { type: 'image/jpeg' }));

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.submit(button.closest('form')!);
    // A write starts a moment after it is asked for.
    await act(() => new Promise((resolve) => setTimeout(resolve)));

    expect(api.create).not.toHaveBeenCalled();
  });

  it('says each refused field under it, and not above the buttons too', async () => {
    api.create.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [
        ['classCategoryId', 'Choose another category.'],
        ['resignationDate', 'Before the joining date.'],
        ['mobile', 'This phone is used.'],
        ['educations[0].degree', 'Too long for a degree.'],
        ['emergencyContacts[0].contactName', 'Too long for a name.'],
      ]),
    );
    await opened('add');
    await fillRequired();
    await press('Add education');
    await type(/^Degree/, 'B.Sc', row('Education 1'));
    await press('Add emergency contact');
    await type(/^Name/, 'Arun', row('Contact 1'));
    await type(/^Phone number/, '9000000013', row('Contact 1'));
    await save();

    await waitFor(() => expect(field(/^Mobile/)).toHaveAccessibleDescription('This phone is used.'));
    expect(field(/^Category/)).toHaveAccessibleDescription('Choose another category.');
    expect(field(/^Resignation date/)).toHaveAccessibleDescription('Before the joining date.');
    expect(field(/^Degree/, row('Education 1'))).toHaveAccessibleDescription('Too long for a degree.');
    expect(field(/^Name/, row('Contact 1'))).toHaveAccessibleDescription('Too long for a name.');
    expect(screen.queryByText(/VALIDATION_FAILED/)).not.toBeInTheDocument();
    // What was said of the phone as a whole goes when the number is typed in.
    await type(/^Mobile/, '2');
    expect(field(/^Mobile/)).not.toHaveAccessibleDescription();
  });

  it.each(['class-categories', 'designations'])(
    'reads the %s again when they could not be read',
    async (type) => {
      const lists = masters.getMockImplementation()!;
      let failures = 1;
      masters.mockImplementation(async (list: { type: string }) => {
        if (list.type === type && failures-- > 0) throw refused(500, 'INTERNAL');
        return lists(list);
      });
      show('add');

      await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
    },
  );

  it('keeps a refusal with the row it was about when another is taken away', async () => {
    api.create.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [['educations[1].degree', 'Too long for a degree']]),
    );
    await opened('add');
    await fillRequired();
    await press('Add education');
    await type(/^Degree/, 'B.Sc', row('Education 1'));
    await press('Add education');
    await type(/^Degree/, 'B.Ed', row('Education 2'));
    await save();
    await waitFor(() =>
      expect(field(/^Degree/, row('Education 2'))).toHaveAccessibleDescription('Too long for a degree'),
    );

    await press('Remove education 1');

    expect(field(/^Degree/, row('Education 1'))).toHaveValue('B.Ed');
    expect(field(/^Degree/, row('Education 1'))).toHaveAccessibleDescription('Too long for a degree');
    expect(screen.getByRole('button', { name: 'Add education' })).toHaveFocus();
    // Typing in it lets the refusal go.
    await type(/^Degree/, '.', row('Education 1'));
    expect(field(/^Degree/, row('Education 1'))).not.toHaveAccessibleDescription();
  });

  it('moves the keyboard into a row just added', async () => {
    await opened('add');
    await press('Add emergency contact');
    expect(field(/^Name/, row('Contact 1'))).toHaveFocus();
    expect(field(/^Country code/, row('Contact 1'))).toHaveValue('91');
  });

  it.each([
    ['EMPLOYEE_ID_TAKEN', 'Another staff member of this Institution has this Employee ID.'],
    ['DUPLICATE', 'This person already has a staff record in this Society.'],
    ['ROLE_CONFLICT', "This email belongs to a platform account, which can't also be staff."],
    ['REFERENCE_INACTIVE', 'Something you chose is no longer available. Choose again.'],
    ['NOT_FOUND', 'This Institution could not be found. It may have been deactivated.'],
  ])('says %s in the app’s words, and can be saved again', async (code, words) => {
    api.create.mockRejectedValueOnce(refused(409, code));
    await opened('add');
    await fillRequired();
    await save();
    expect(await screen.findByText(words)).toBeInTheDocument();

    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
  });

  it('sends a photo and keeps its ID for the save', async () => {
    await opened('add');
    await fillRequired();
    await userEvent.upload(field('Staff photo'), new File(['x'], 'me.jpg', { type: 'image/jpeg' }));
    await screen.findByRole('button', { name: 'Remove photo' });
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(upload).toHaveBeenCalledExactlyOnceWith({ purpose: 4, institutionId: 'i1' }, expect.any(File));
    expect(api.create.mock.lastCall![0]).toMatchObject({ photoFileId: 'f7' });
  });

  it('asks for an Institution when the address names none', async () => {
    window.history.replaceState(null, '', '/school/staff/new');
    show('add');
    expect(
      await screen.findByText('This Institution could not be found. It may have been deactivated.'),
    ).toBeInTheDocument();
  });
});

describe('editing staff', () => {
  it('starts from the record, with the login not to be changed here', async () => {
    await opened('edit');
    expect(field(/^Email/)).toHaveValue('meera@staff.test');
    expect(field(/^Email/)).toHaveAttribute('readonly');
    expect(field(/^Email/)).toHaveAccessibleDescription("The login email can't be changed here.");
    expect(field(/^Category/)).toHaveValue('cat1');
    expect(field(/^Employment type/)).toHaveValue('4');
    expect(field(/^Degree/, row('Education 2'))).toHaveValue('M.Sc');
    expect(field(/^Name/, row('Contact 1'))).toHaveValue('Arun');
  });

  it('sends every field with the version, clearing what was emptied, and never the login', async () => {
    await opened('edit');
    for (const label of [/^Last name/, /^Employee ID/, /^Joining date/, /^Resignation date/]) {
      await userEvent.clear(field(label));
    }
    await userEvent.selectOptions(field(/^Designation/), '');
    await userEvent.selectOptions(field(/^Employment type/), '');
    await press('Remove education 1');
    await press('Remove contact 2');
    await press('Remove contact 1');
    await save();

    await saved();
    expect(sent()).toEqual({
      firstName: 'Meera',
      lastName: null,
      gender: 2,
      dateOfBirth: '1990-05-17',
      bloodGroup: 'O+',
      nationality: 'Indian',
      mobile: { countryCode: '91', number: '9000000011' },
      alternateNumber: '9000000012',
      address: {
        line1: '4 Lake Road',
        line2: null,
        pincode: '560002',
        countryId: 'in',
        stateId: 'ka',
        cityId: 'blr',
      },
      employeeCode: null,
      classCategoryId: 'cat1',
      designationId: null,
      employmentType: null,
      joiningDate: null,
      resignationDate: null,
      educations: [{ degree: 'M.Sc' }],
      emergencyContacts: [],
      version: 3,
    });
    expect(router.replace).toHaveBeenCalledWith('/school/staff/view?id=m1');
    expect(screen.getByText('Staff saved')).toBeInTheDocument();
  });

  it('can save again after a save that failed', async () => {
    api.update.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    await opened('edit');
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    await screen.findByText(/went wrong/);

    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(2));
    // The dates it was read with.
    expect(sent()).toMatchObject({ joiningDate: '2020-06-01', resignationDate: '2027-03-31' });
  });

  it('keeps the version it started from though the record is read again', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    show('edit', queryClient);
    await screen.findByRole('button', { name: 'Save' });
    await waitFor(() => expect(field(/^Country$/)).toHaveValue('in'));
    api.get.mockResolvedValue(member({ version: 9 }));
    await act(() => queryClient.invalidateQueries({ queryKey: ['school', 'staff'] }));

    await save();

    await saved();
    expect(sent().version).toBe(3);
  });

  it('shows what was saved at once', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    api.update.mockResolvedValue(member({ firstName: 'Saved' }));
    show('edit', queryClient);
    await screen.findByRole('button', { name: 'Save' });
    await waitFor(() => expect(field(/^Country$/)).toHaveValue('in'));
    api.get.mockReturnValue(new Promise(() => {}));

    await save();

    await waitFor(() =>
      expect(queryClient.getQueryData(['school', 'staff', 'one', 'm1'])).toMatchObject({
        firstName: 'Saved',
      }),
    );
  });

  it('marks at most one contact primary', async () => {
    await opened('edit');
    const primary = (name: string) => within(row(name)).getByRole('switch', { name: 'Primary' });
    expect(primary('Contact 1')).toBeChecked();

    await userEvent.click(primary('Contact 2'));
    expect(primary('Contact 1')).not.toBeChecked();
    expect(primary('Contact 2')).toBeChecked();
    await userEvent.click(primary('Contact 2'));
    expect(primary('Contact 2')).not.toBeChecked();
    await save();

    await saved();
    expect(sent().emergencyContacts.map((one: { isPrimary: boolean }) => one.isPrimary)).toEqual([
      false,
      false,
    ]);
  });

  it('says why the mark on a contact was refused, until it is chosen again', async () => {
    api.update.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [['emergencyContacts[0].isPrimary', 'Only one is primary']]),
    );
    await opened('edit');
    await save();
    const primary = within(row('Contact 1')).getByRole('switch', { name: 'Primary' });
    await waitFor(() => expect(primary).toHaveAccessibleDescription('Only one is primary'));

    await userEvent.click(primary);
    expect(screen.queryByText('Only one is primary')).not.toBeInTheDocument();
  });

  it('takes no more rows than a record may hold', async () => {
    const line = member().educations[0]!;
    const contact = { ...member().emergencyContacts[1]! };
    api.get.mockResolvedValue(
      member({ educations: Array(20).fill(line), emergencyContacts: Array(10).fill(contact) }),
    );
    await opened('edit');
    for (const name of ['Add education', 'Add emergency contact']) {
      expect(screen.getByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
      await press(name);
    }
    expect(screen.getAllByRole('group', { name: /^Education \d+$/ })).toHaveLength(20);
    expect(screen.getAllByRole('group', { name: /^Contact \d+$/ })).toHaveLength(10);
  }, 20_000);

  it('keeps a designation that is no longer offered, without sending another', async () => {
    api.get.mockResolvedValue(member({ designationId: 'old' }));
    await opened('edit');
    expect(field(/^Designation/)).toHaveValue('old');
    expect(field(/^Designation/)).toHaveDisplayValue('No longer offered (kept)');
  });

  it('sends a photo only when a new one was chosen', async () => {
    api.get.mockResolvedValue(member({ photoFileId: 'f1' }));
    await opened('edit');
    expect(screen.getByText('A photo is saved. Choose another to replace it.')).toBeInTheDocument();
    await save();
    await saved();
    expect(sent()).not.toHaveProperty('photoFileId');
  });

  it('sends the new photo of a member', async () => {
    await opened('edit');
    await userEvent.upload(field('Staff photo'), new File(['x'], 'me.jpg', { type: 'image/jpeg' }));
    await screen.findByRole('button', { name: 'Remove photo' });
    await save();

    await saved();
    expect(sent().photoFileId).toBe('f7');
  });

  it('starts again from what is stored after someone else saved first', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await opened('edit');
    await type(/^First name/, ' Mine');
    await save();
    await screen.findByRole('button', { name: 'Reload' });
    api.get.mockResolvedValue(member({ firstName: 'Theirs', version: 4 }));

    await press('Reload');

    await waitFor(() => expect(field(/^First name/)).toHaveValue('Theirs'));
    expect(field(/^First name/)).toHaveFocus();
  });

  it('says of a record deactivated meanwhile that it is not found', async () => {
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await opened('edit');
    await save();
    expect(
      await screen.findByText('This staff member could not be found. They may have been deactivated.'),
    ).toBeInTheDocument();
  });

  it.each([
    ['a deactivated record', () => api.get.mockResolvedValue(member({ status: 0 }))],
    ['one that cannot be found', () => api.get.mockRejectedValue(refused(404, 'NOT_FOUND'))],
  ])('does not edit %s', async (_, given) => {
    given();
    show('edit');
    expect(
      await screen.findByText('This staff member could not be found. They may have been deactivated.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});

describe('the edit page and its reads', () => {
  const pending = () => new Promise<never>(() => {});
  const listOf = (type: string) => masters.getMockImplementation()!({ type });
  const without = (held: string) => {
    const lists = masters.getMockImplementation()!;
    masters.mockImplementation((list: { type: string }) => (list.type === held ? pending() : lists(list)));
  };

  it.each(['class-categories', 'designations'])('waits for the %s before it shows the form', async (type) => {
    without(type);
    show('edit');
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve)));

    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it.each(['class-categories', 'designations'])(
    'reads the %s again when they could not be read',
    async (type) => {
      const entries = await listOf(type);
      const lists = masters.getMockImplementation()!;
      let failures = 1;
      masters.mockImplementation(async (list: { type: string }) => {
        if (list.type !== type) return lists(list);
        if (failures-- > 0) throw refused(500, 'INTERNAL');
        return entries;
      });
      show('edit');

      await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
    },
  );

  it('starts from a fresh read, though the record was just read', async () => {
    // As the app holds what it reads: fresh for a while.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    queryClient.setQueryData(['school', 'staff', 'one', 'm1'], member({ firstName: 'Earlier' }));

    show('edit', queryClient);

    await screen.findByRole('button', { name: 'Save' });
    expect(field(/^First name/)).toHaveValue('Meera');
  });

  it('has the list read again after an edit', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const list = ['school', 'staff', 'list', 'another'];
    queryClient.setQueryData(list, []);
    show('edit', queryClient);
    await screen.findByRole('button', { name: 'Save' });
    expect(queryClient.getQueryState(list)?.isInvalidated).toBe(false);

    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    await waitFor(() => expect(queryClient.getQueryState(list)?.isInvalidated).toBe(true));
  });

  it('says a refused state under it', async () => {
    api.update.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [['address.stateId', 'Choose a state of the country.']]),
    );
    await opened('edit');

    await save();

    await waitFor(() =>
      expect(field(/^State/)).toHaveAccessibleDescription('Choose a state of the country.'),
    );
    // Said there alone, not above the buttons too.
    expect(screen.queryByText(/VALIDATION_FAILED/)).not.toBeInTheDocument();
    await userEvent.selectOptions(field(/^State/), '');
    expect(field(/^State/)).not.toHaveAccessibleDescription();
  });

  it('shows the state chosen as loading until the states arrive', async () => {
    without('states');
    await opened('edit');

    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^State/ })).toHaveDisplayValue(
      inEnglish('loading'),
    );
  });

  it('saves a member who has no email', async () => {
    api.get.mockResolvedValue(member({ person: { id: 'p9', email: '' } }));
    await opened('edit');

    await save();

    await saved();
  });
});

describe('a new staff member as sent', () => {
  // A browser trims what an email field holds; the body does not rely on it.
  it('has no spaces around the login', () => {
    expect(newStaff({ ...staffValues(), email: ' meera@staff.test ' }, 'i1').email).toBe('meera@staff.test');
  });
});

describe('the staff writes', () => {
  it('go where the API says', async () => {
    const data = vi.fn().mockResolvedValue(member());
    const client = createStaffApi({ data } as unknown as ApiClient);
    const body = { email: 'a@staff.test' } as never;
    await client.create(body);
    expect(data).toHaveBeenLastCalledWith('staff', { method: 'POST', body });
    await client.update('a b', body);
    expect(data).toHaveBeenLastCalledWith('staff/a%20b', { method: 'PATCH', body });
  });
});
