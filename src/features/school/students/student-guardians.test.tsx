import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { StudentScreen } from './student-screen';
import type { Guardian, Student } from './types';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  addGuardian: vi.fn(),
  updateGuardian: vi.fn(),
  removeGuardian: vi.fn(),
}));
vi.mock('./students-api', async (original) => ({ ...(await original<object>()), studentsApi: api }));
vi.mock('../classes/classes-api', () => ({ classesApi: { list: vi.fn(async () => []) } }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: { list: vi.fn(async () => []) } }));
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: vi.fn(async () => []) } }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const guardian = (change: Partial<Guardian> = {}): Guardian => ({
  id: 'g1',
  firstName: 'Meena',
  lastName: 'Rao',
  relation: 2,
  phone: { countryCode: '91', number: '9000000003' },
  alternatePhone: null,
  email: 'meena@school.test',
  occupation: 'Teacher',
  isPrimary: true,
  isEmergencyContact: false,
  version: 3,
  ...change,
});

/** A second guardian, without a login. */
const ravi = guardian({
  id: 'g2',
  firstName: 'Ravi',
  relation: 1,
  phone: { countryCode: '91', number: '9000000004' },
  email: null,
  occupation: null,
  isPrimary: false,
});

const student = (guardians: Guardian[] = [guardian(), ravi], status = 1): Student => ({
  id: 'st1',
  institutionId: 'i1',
  admissionNo: 'A-101',
  firstName: 'Asha',
  lastName: 'Rao',
  gender: null,
  dateOfBirth: null,
  bloodGroup: null,
  nationality: null,
  photoFileId: null,
  admissionDate: null,
  contactEmail: null,
  mobile: null,
  alternateNumber: null,
  address: { line1: null, line2: null, countryId: null, stateId: null, cityId: null, pincode: null },
  placement: null,
  guardians,
  identity: { aadhaarMasked: null, birthCertificateNumber: null },
  isBlocked: false,
  status,
  version: 4,
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    field ? [{ field, code, message: 'as the server says' }] : [],
  );

/** The profile, with its guardians read from `guardians`. */
async function show(guardians?: Guardian[], status?: number) {
  api.get.mockResolvedValue(student(guardians, status));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <WordsProvider>
          <StudentScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Asha Rao' });
}

const press = (name: string, scope: HTMLElement = document.body) =>
  userEvent.click(within(scope).getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const dialogGone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const item = (name: string) => screen.getByRole('heading', { level: 3, name }).closest('li')!;
const type = async (label: RegExp, value: string) => {
  await userEvent.clear(field(label));
  if (value) await userEvent.type(field(label), value);
};
const fillNew = async () => {
  await type(/^First name/, ' Lata ');
  await userEvent.selectOptions(field(/^Relation/), '2');
  await type(/^Mobile/, '90000 00005');
};

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/students/view?id=st1');
  api.addGuardian.mockResolvedValue(null);
  api.updateGuardian.mockResolvedValue(null);
  api.removeGuardian.mockResolvedValue(null);
});

describe('the guardians of a student', () => {
  it('offers to change each, and to remove all but the primary', async () => {
    await show();

    expect(screen.getByRole('button', { name: 'Edit Meena Rao' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Meena Rao' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Ravi Rao' })).toBeInTheDocument();
    expect(item('Meena Rao')).toHaveTextContent('first make another guardian the primary');
    expect(item('Meena Rao')).not.toHaveTextContent('cannot sign in');
    expect(item('Ravi Rao')).toHaveTextContent('No email yet, so they cannot sign in to the app.');
    expect(item('Ravi Rao')).not.toHaveTextContent('first make another guardian');
  });

  it('says nothing of another primary when there is only one guardian', async () => {
    await show([guardian()]);

    expect(item('Meena Rao')).not.toHaveTextContent('first make another guardian');
  });

  it('changes nothing for a student who was deactivated', async () => {
    await show(undefined, 0);

    expect(item('Ravi Rao')).not.toHaveTextContent('cannot sign in');
    for (const name of ['Edit Meena Rao', 'Remove Ravi Rao', 'Add guardian']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('adds no sixth guardian, and says why', async () => {
    await show([guardian(), ...[2, 3, 4, 5].map((n) => ({ ...ravi, id: `g${n}`, firstName: `Ravi${n}` }))]);
    const add = screen.getByRole('button', { name: 'Add guardian' });

    await userEvent.click(add);

    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('A student can have at most five guardians.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('adding a guardian', () => {
  it('asks for a name, a relation and a number, and sends only what was given', async () => {
    await show();
    await press('Add guardian');
    await press('Save', dialog());
    for (const label of [/^First name/, /^Relation/, /^Mobile/]) {
      expect(field(label)).toHaveAccessibleDescription('This field is required.');
    }
    expect(field(/^Email/)).not.toHaveAccessibleDescription('This field is required.');
    expect(api.addGuardian).not.toHaveBeenCalled();

    await fillNew();
    await press('Save', dialog());

    await dialogGone();
    expect(api.addGuardian).toHaveBeenCalledExactlyOnceWith('st1', {
      firstName: 'Lata',
      relation: 2,
      phone: { countryCode: '91', number: '9000000005' },
      isPrimary: false,
      isEmergencyContact: false,
    });
    expect(await screen.findByText('Lata added')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('wants an email once they are to be the primary guardian', async () => {
    await show();
    await press('Add guardian');
    await fillNew();
    await userEvent.click(within(dialog()).getByRole('switch', { name: 'Primary guardian' }));
    await press('Save', dialog());

    expect(field(/^Email/)).toHaveAccessibleDescription('This field is required.');
    expect(api.addGuardian).not.toHaveBeenCalled();
    await type(/^Email/, 'lata@school.test');
    await press('Save', dialog());

    await dialogGone();
    expect(api.addGuardian.mock.lastCall![1]).toMatchObject({ email: 'lata@school.test', isPrimary: true });
  });

  it.each([
    ['ALREADY_GUARDIAN', 409, 'This person is already a guardian of this student.'],
    ['NOT_FOUND', 404, 'This guardian or student is no longer available.'],
    ['GUARDIAN_LIMIT_REACHED', 409, 'A student can have at most five guardians.'],
    ['ACCOUNT_BLOCKED', 409, "This email belongs to a blocked account, so it can't be a parent's login."],
    ['INVALID_STATE', 409, "This email belongs to an inactive account, so it can't be a parent's login."],
    ['EMAIL_IN_USE', 409, 'This email was taken a moment ago. Try again.'],
    ['ROLE_CONFLICT', 409, "A guardian's email belongs to a platform account, which can't also be a parent."],
  ])('says %s in the app’s words and keeps what was typed', async (code, status, words) => {
    api.addGuardian.mockRejectedValue(refused(status, code));
    await show();
    await press('Add guardian');
    await fillNew();
    await press('Save', dialog());

    expect(await within(dialog()).findByText(words)).toBeInTheDocument();
    expect(field(/^First name/)).toHaveValue(' Lata ');
    // Reading again is offered only when someone else saved first.
    expect(within(dialog()).queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it('sends the emergency mark and the last name, and names them in full', async () => {
    await show();
    await press('Add guardian');
    await fillNew();
    await type(/^Last name/, 'Rao');
    await userEvent.click(within(dialog()).getByRole('switch', { name: 'Emergency contact' }));
    await press('Save', dialog());

    await dialogGone();
    expect(api.addGuardian.mock.lastCall![1]).toMatchObject({ lastName: 'Rao', isEmergencyContact: true });
    expect(await screen.findByText('Lata Rao added')).toBeInTheDocument();
  });

  it('sends once however often Save is pressed, and shows that it is busy', async () => {
    let answer = () => {};
    api.addGuardian.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
    await show();
    await press('Add guardian');
    await fillNew();
    const form = dialog().querySelector('form')!;

    // Both before the screen is drawn busy, as a double press can be.
    act(() => {
      form.requestSubmit();
      form.requestSubmit();
    });

    await waitFor(() =>
      expect(within(dialog()).getByRole('button', { name: /Save/ })).toHaveAttribute('aria-busy', 'true'),
    );
    await act(async () => answer());
    await dialogGone();
    expect(api.addGuardian).toHaveBeenCalledOnce();
  });

  it('says a refused relation under its field alone', async () => {
    api.addGuardian.mockRejectedValue(refused(400, 'VALIDATION_FAILED', 'relation'));
    await show();
    await press('Add guardian');
    await fillNew();
    await press('Save', dialog());

    await waitFor(() => expect(field(/^Relation/)).toHaveAccessibleDescription('as the server says'));
    // Not over the form as well.
    expect(within(dialog()).queryByText('VALIDATION_FAILED')).toBeNull();
  });

  it('says a refused field under it until it is typed in again', async () => {
    api.addGuardian.mockRejectedValue(refused(409, 'EMAIL_IN_USE', 'email'));
    await show();
    await press('Add guardian');
    await fillNew();
    await type(/^Email/, 'used@school.test');
    await press('Save', dialog());

    await waitFor(() => expect(field(/^Email/)).toHaveAttribute('aria-invalid', 'true'));
    expect(within(dialog()).queryByText('EMAIL_IN_USE')).toBeNull();
    await userEvent.type(field(/^Email/), 'x');
    expect(field(/^Email/)).not.toHaveAttribute('aria-invalid', 'true');
  });
});

describe('changing a guardian', () => {
  it('starts from the record, holds the primary mark, and sends the version with what was emptied', async () => {
    await show();
    await press('Edit Meena Rao');
    expect(dialog()).toHaveTextContent('Edit guardian');
    expect(field(/^First name/)).toHaveValue('Meena');
    expect(field(/^Email/)).toHaveValue('meena@school.test');
    expect(within(dialog()).getByRole('switch', { name: 'Primary guardian' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await type(/^Last name/, '');
    await type(/^Occupation/, '');

    await press('Save', dialog());

    await dialogGone();
    expect(api.updateGuardian).toHaveBeenCalledExactlyOnceWith('g1', {
      version: 3,
      firstName: 'Meena',
      relation: 2,
      phone: { countryCode: '91', number: '9000000003' },
      isPrimary: true,
      isEmergencyContact: false,
      lastName: null,
      alternatePhone: null,
      email: 'meena@school.test',
      occupation: null,
    });
    expect(await screen.findByText('Meena saved')).toBeInTheDocument();
  });

  it('keeps everything the record holds when nothing is changed', async () => {
    const filled = guardian({
      phone: { countryCode: '44', number: '7700900123' },
      alternatePhone: '9000000009',
      isEmergencyContact: true,
    });
    await show([filled]);
    await press('Edit Meena Rao');
    await press('Save', dialog());

    await dialogGone();
    expect(api.updateGuardian).toHaveBeenCalledExactlyOnceWith('g1', {
      version: 3,
      firstName: 'Meena',
      lastName: 'Rao',
      relation: 2,
      phone: { countryCode: '44', number: '7700900123' },
      alternatePhone: '9000000009',
      email: 'meena@school.test',
      occupation: 'Teacher',
      isPrimary: true,
      isEmergencyContact: true,
    });
  });

  it('sends a name without the spaces around it', async () => {
    await show();
    await press('Edit Meena Rao');
    await type(/^First name/, '  Meenakshi  ');
    await press('Save', dialog());

    await dialogGone();
    expect(api.updateGuardian.mock.lastCall![1]).toMatchObject({ firstName: 'Meenakshi' });
    expect(await screen.findByText('Meenakshi Rao saved')).toBeInTheDocument();
  });

  it('closes the question and says why when a new address is refused', async () => {
    api.updateGuardian.mockRejectedValue(refused(409, 'ACCOUNT_BLOCKED'));
    await show();
    await press('Edit Meena Rao');
    await type(/^Email/, 'new@school.test');
    await press('Save', dialog());
    await press('Change email', screen.getByRole('dialog', { name: 'Change their login email?' }));

    expect(await screen.findByText(/belongs to a blocked account/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Change their login email?' })).toBeNull();
    expect(field(/^Email/)).toHaveValue('new@school.test');
  });

  it('starts the question that takes a login away on Cancel', async () => {
    const uncle = guardian({ id: 'g3', firstName: 'Asha’s', lastName: 'uncle', isPrimary: false });
    await show([guardian(), uncle]);
    await press('Edit Asha’s uncle');
    await type(/^Email/, '');
    await press('Save', dialog());

    const asked = screen.getByRole('dialog', { name: 'Remove their login?' });
    expect(within(asked).getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('asks for the email of a primary guardian saved without one', async () => {
    await show([guardian({ email: null })]);
    await press('Edit Meena Rao');
    await press('Save', dialog());

    expect(field(/^Email/)).toHaveAccessibleDescription('This field is required.');
    expect(api.updateGuardian).not.toHaveBeenCalled();
  });

  it('gives the primary mark only when it is switched on', async () => {
    await show();
    await press('Edit Ravi Rao');
    await press('Save', dialog());
    await dialogGone();

    expect(api.updateGuardian.mock.lastCall![1]).not.toHaveProperty('isPrimary');
  });

  it.each([
    [
      'another address',
      'Edit Meena Rao',
      'new@school.test',
      'Change their login email?',
      'Change email',
      'new@school.test',
    ],
    ['no address', 'Edit Asha’s uncle', '', 'Remove their login?', 'Remove login', null],
  ])('asks before a login moves to %s', async (_, edit, email, title, confirm, sent) => {
    const uncle = guardian({ id: 'g3', firstName: 'Asha’s', lastName: 'uncle', isPrimary: false });
    await show([guardian(), uncle]);
    await press(edit);
    await type(/^Email/, email);
    await press('Save', dialog());

    const asked = () => screen.getByRole('dialog', { name: title });
    await press('Cancel', asked());
    expect(api.updateGuardian).not.toHaveBeenCalled();
    expect(field(/^Email/)).toHaveValue(email);

    await press('Save', dialog());
    await press(confirm, asked());

    await dialogGone();
    expect(api.updateGuardian.mock.lastCall![1]).toMatchObject({ email: sent });
  });

  it('does not ask when only the case of the address changes', async () => {
    await show();
    await press('Edit Meena Rao');
    await type(/^Email/, 'Meena@School.test');
    await press('Save', dialog());

    await dialogGone();
    expect(api.updateGuardian).toHaveBeenCalledOnce();
  });

  it('starts again from the record after someone else saved first', async () => {
    api.updateGuardian.mockRejectedValueOnce(refused(409, 'VERSION_CONFLICT'));
    await show();
    await press('Edit Meena Rao');
    await type(/^Occupation/, 'Doctor');
    api.get.mockResolvedValue(student([guardian({ occupation: 'Banker', version: 4 }), ravi]));
    await press('Save', dialog());

    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Reload' }));

    expect(field(/^Occupation/)).toHaveValue('Banker');
    expect(within(dialog()).queryByRole('button', { name: 'Reload' })).toBeNull();
    await press('Save', dialog());
    await dialogGone();
    expect(api.updateGuardian.mock.lastCall![1]).toMatchObject({ version: 4, occupation: 'Banker' });
  });

  it('says when Reload could not read the record, and can be asked again', async () => {
    api.updateGuardian.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await show();
    await press('Edit Meena Rao');
    await type(/^Occupation/, 'Doctor');
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await press('Save', dialog());
    await within(dialog()).findByRole('button', { name: 'Reload' });
    expect(within(dialog()).queryByText(/Could not refresh/)).toBeNull();

    await press('Reload', dialog());

    expect(await within(dialog()).findByText(/Could not refresh/)).toBeInTheDocument();
    expect(field(/^Occupation/)).toHaveValue('Doctor');
    api.get.mockResolvedValue(student([guardian({ occupation: 'Banker', version: 4 }), ravi]));
    await press('Reload', dialog());

    await waitFor(() => expect(field(/^Occupation/)).toHaveValue('Banker'));
    expect(within(dialog()).queryByText(/Could not refresh/)).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it('holds Save and Cancel while the record is read again', async () => {
    api.updateGuardian.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await show();
    await press('Edit Meena Rao');
    await press('Save', dialog());
    await within(dialog()).findByRole('button', { name: 'Reload' });
    let answer = (_: Student) => {};
    api.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    await press('Reload', dialog());

    expect(within(dialog()).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.click(within(dialog()).getByRole('button', { name: /Save/ }));
    expect(api.updateGuardian).toHaveBeenCalledOnce();
    await act(async () => answer(student([guardian({ version: 4 }), ravi])));
    await waitFor(() => expect(within(dialog()).getByRole('button', { name: 'Cancel' })).toBeEnabled());
  });

  it.each([
    ['someone else removed them', () => student([guardian()])],
    ['the student was deactivated', () => ({ ...student([guardian(), ravi]), status: 0 as const })],
  ])('says on Reload that there is nothing to change when %s', async (_, now) => {
    api.updateGuardian.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await show();
    await press('Edit Ravi Rao');
    api.get.mockResolvedValue(now());
    await press('Save', dialog());

    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Reload' }));

    expect(
      await within(dialog()).findByText('This guardian or student is no longer available.'),
    ).toBeInTheDocument();
    expect(within(dialog()).queryByRole('button', { name: 'Reload' })).toBeNull();
    expect(within(dialog()).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
    // Reload had the keyboard, which stays in the dialog.
    await waitFor(() => expect(dialog()).toContainElement(document.activeElement as HTMLElement));
    await press('Save', dialog());
    expect(api.updateGuardian).toHaveBeenCalledOnce();
    await press('Cancel', dialog());
    await dialogGone();
  });
});

describe('removing a guardian', () => {
  it('asks first, then removes them', async () => {
    await show();
    await press('Remove Ravi Rao');
    expect(dialog()).toHaveTextContent('Remove Ravi Rao?');
    await press('Cancel', dialog());
    await dialogGone();
    expect(api.removeGuardian).not.toHaveBeenCalled();
    await press('Remove Ravi Rao');
    api.get.mockResolvedValue(student([guardian()]));

    await press('Remove', dialog());

    await dialogGone();
    expect(api.removeGuardian).toHaveBeenCalledExactlyOnceWith('g2');
    expect(await screen.findByText('Ravi Rao removed')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Ravi Rao' })).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it('shows that it is busy while the server is asked', async () => {
    let answer = () => {};
    api.removeGuardian.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
    await show();
    await press('Remove Ravi Rao');
    await press('Remove', dialog());

    const button = within(dialog()).getByRole('button', { name: /Remove/ });
    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
    await userEvent.click(button);
    await act(async () => answer());
    await dialogGone();
    expect(api.removeGuardian).toHaveBeenCalledOnce();
  });

  it('says why when they were the last one by now', async () => {
    api.removeGuardian.mockRejectedValue(refused(409, 'LAST_GUARDIAN'));
    await show();
    await press('Remove Ravi Rao');
    await press('Remove', dialog());

    expect(
      await within(dialog()).findByText('A student must keep at least one guardian.'),
    ).toBeInTheDocument();
  });

  it('says why when they are the primary by now', async () => {
    api.removeGuardian.mockRejectedValue(refused(409, 'PRIMARY_GUARDIAN_REQUIRED'));
    await show();
    await press('Remove Ravi Rao');
    await press('Remove', dialog());

    expect(
      await within(dialog()).findByText(
        'This is the primary guardian. Make another guardian the primary first.',
      ),
    ).toBeInTheDocument();
    await press('Cancel', dialog());
    await dialogGone();
    // What was refused is not said again over the next one.
    await press('Remove Ravi Rao');
    expect(dialog()).not.toHaveTextContent('Make another guardian');
  });
});
