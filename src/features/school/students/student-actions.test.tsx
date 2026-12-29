import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { todayIst, addDays } from '@/lib/format/date';
import { WordsProvider } from '@/words/words';
import { StudentScreen } from './student-screen';
import { createStudentsApi } from './students-api';
import type { Student } from './types';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  block: vi.fn(),
  setIdentity: vi.fn(),
  revealAadhaar: vi.fn(),
  move: vi.fn(),
  correctClass: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./students-api', async (original) => ({ ...(await original<object>()), studentsApi: api }));

const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: vi.fn(async () => []) } }));

const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-picture', () => ({ uploadPhoto: upload }));
vi.mock('@/lib/files/use-file-link', () => ({
  useFileLink: (fileId: string | null) => (fileId ? `https://store.test/${fileId}.jpg` : undefined),
}));

vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

function student(change: Partial<Student> = {}): Student {
  return {
    id: 'st1',
    institutionId: 'i1',
    admissionNo: 'A-101',
    firstName: 'Asha',
    lastName: 'Rao',
    gender: null,
    dateOfBirth: null,
    bloodGroup: null,
    nationality: null,
    photoFileId: 'f9',
    admissionDate: null,
    contactEmail: null,
    mobile: null,
    alternateNumber: null,
    address: { line1: null, line2: null, countryId: null, stateId: null, cityId: null, pincode: null },
    placement: {
      academicYearId: 'y1',
      classId: 'c5',
      sectionId: 's5a',
      rollNumber: '12',
      startDate: '2026-06-01',
    },
    guardians: [],
    identity: { aadhaarMasked: 'XXXX XXXX 1234', birthCertificateNumber: null },
    isBlocked: false,
    status: 1,
    version: 4,
    ...change,
  };
}

const refused = (
  status: number,
  code: string,
  { field, details }: { field?: string; details?: Record<string, unknown> } = {},
) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    field ? [{ field, code, message: 'as the server says' }] : [],
    details,
  );

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <StudentScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

const opened = () => screen.findByRole('heading', { level: 1, name: 'Asha Rao' });
const press = (name: string | RegExp, scope: HTMLElement = document.body) =>
  userEvent.click(within(scope).getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const dialogGone = () => waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const numberOf = (label: string) => screen.getByRole('group', { name: label });
const banner = (scope: HTMLElement = document.body) =>
  waitFor(() => {
    const said = within(scope)
      .getAllByRole('alert')
      .filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/students/view?id=st1');
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 2 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
  ]);
  sections.list.mockImplementation(async (classId: string) =>
    classId === 'c5'
      ? [
          { id: 's5a', displayName: 'A' },
          { id: 's5b', displayName: 'B' },
        ]
      : [{ id: 's6a', displayName: 'A' }],
  );
  api.get.mockResolvedValue(student());
  upload.mockResolvedValue('f7');
});

describe('the photo', () => {
  it('sends a new one and sets it with the version read', async () => {
    api.update.mockResolvedValue(student());
    show();
    await opened();
    const picture = new File(['jpg'], 'me.jpg', { type: 'image/jpeg' });

    await userEvent.upload(screen.getByLabelText('Student photo'), picture);

    await waitFor(() =>
      expect(api.update).toHaveBeenCalledExactlyOnceWith('st1', { version: 4, photoFileId: 'f7' }),
    );
    expect(upload).toHaveBeenCalledWith({ purpose: 3, institutionId: 'i1' }, picture);
  });

  it('takes it off, and then offers to add one', async () => {
    api.update.mockResolvedValue(student({ photoFileId: null }));
    show();
    await opened();
    api.get.mockResolvedValue(student({ photoFileId: null, version: 5 }));

    await press('Remove photo');

    expect(await screen.findByRole('button', { name: 'Add photo' })).toHaveFocus();
    expect(api.update).toHaveBeenCalledWith('st1', { version: 4, photoFileId: null });
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ['VALIDATION_FAILED', 400, 'This photo could not be used. Choose another one.'],
    ['NOT_FOUND', 404, /This student could not be found\. They may have been deactivated/],
  ])('says %s in the app’s words', async (code, status, words) => {
    api.update.mockRejectedValue(refused(status, code));
    show();
    await opened();

    await userEvent.upload(
      screen.getByLabelText('Student photo'),
      new File(['x'], 'me.png', { type: 'image/png' }),
    );

    expect(await screen.findByText(words)).toBeInTheDocument();
  });
});

describe('the header', () => {
  const pictures = () => document.querySelectorAll('img[src="https://store.test/f9.jpg"]');

  it('shows the photo once: on its card while they are here, beside the name once they have left', async () => {
    show();
    await opened();
    expect(pictures()).toHaveLength(1);
    api.get.mockResolvedValue(student({ status: 0, placement: null }));
    cleanup();

    show();
    await opened();

    expect(screen.queryByRole('button', { name: 'Change photo' })).toBeNull();
    expect(pictures()).toHaveLength(1);
  });
});

describe('parent access', () => {
  it('blocks after asking, and then offers to restore it', async () => {
    api.block.mockResolvedValue(student({ isBlocked: true }));
    show();
    await opened();
    await press('Block parent access');
    expect(dialog()).toHaveTextContent('Block parent access to Asha Rao?');
    expect(api.block).not.toHaveBeenCalled();
    api.get.mockResolvedValue(student({ isBlocked: true }));

    await press('Block parent access', dialog());

    await dialogGone();
    expect(api.block).toHaveBeenCalledExactlyOnceWith('st1', true);
    expect(await screen.findByText('Parent access to Asha Rao blocked')).toBeInTheDocument();
    expect(screen.getByText(/Parent access is blocked/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore parent access' })).toBeInTheDocument();
  });

  it('restores it', async () => {
    api.get.mockResolvedValue(student({ isBlocked: true }));
    api.block.mockResolvedValue(student());
    show();
    await opened();
    await press('Restore parent access');
    api.get.mockResolvedValue(student());

    await press('Restore parent access', dialog());

    await dialogGone();
    expect(api.block).toHaveBeenCalledExactlyOnceWith('st1', false);
    expect(await screen.findByText('Parent access to Asha Rao restored')).toBeInTheDocument();
  });

  it('shows how it is now when someone else changed it first, and says so', async () => {
    api.block.mockRejectedValue(refused(409, 'INVALID_STATE'));
    show();
    await opened();
    await press('Block parent access');
    api.get.mockResolvedValue(student({ isBlocked: true }));

    await press('Block parent access', dialog());

    await dialogGone();
    expect(await banner()).toHaveTextContent(/Someone else already changed this child's parent access/);
    expect(screen.getByRole('button', { name: 'Restore parent access' })).toBeInTheDocument();
  });
});

describe('asking about parent access', () => {
  it('keeps the question it asked while the record changes behind it', async () => {
    api.block.mockReturnValue(new Promise(() => {}));
    const queryClient = show();
    await opened();
    await press('Block parent access');
    api.get.mockResolvedValue(student({ isBlocked: true }));

    await act(() => queryClient.invalidateQueries());

    await screen.findByText(/Parent access is blocked/);
    expect(dialog()).toHaveTextContent('Block parent access to Asha Rao?');
    await press('Block parent access', dialog());
    expect(api.block).toHaveBeenCalledExactlyOnceWith('st1', true);
  });

  it('can be asked again after a refusal, which is forgotten then', async () => {
    api.block.mockRejectedValue(refused(409, 'INVALID_STATE'));
    show();
    await opened();
    await press('Block parent access');
    await press('Block parent access', dialog());
    await dialogGone();
    await banner();

    await press('Block parent access');

    expect(screen.queryByText(/Someone else already changed/)).toBeNull();
    await press('Block parent access', dialog());
    await dialogGone();
    expect(api.block).toHaveBeenCalledTimes(2);
  });
});

describe('the Aadhaar number', () => {
  it('is checked before it is sent, and says when another Institution holds it', async () => {
    api.setIdentity.mockResolvedValue({ data: {}, warnings: ['AADHAAR_EXISTS_IN_SOCIETY'] });
    show();
    await opened();
    await press('Change number', numberOf('Aadhaar number'));
    expect(field(/^Aadhaar number/).value).toBe('');

    await userEvent.type(field(/^Aadhaar number/), '1234');
    await press('Save number', dialog());
    expect(field(/^Aadhaar number/)).toHaveAccessibleDescription('Check the twelve digits.');
    expect(api.setIdentity).not.toHaveBeenCalled();

    await userEvent.clear(field(/^Aadhaar number/));
    await userEvent.type(field(/^Aadhaar number/), '2345 6789 0123');
    await press('Save number', dialog());

    await dialogGone();
    expect(api.setIdentity).toHaveBeenCalledExactlyOnceWith('st1', { aadhaarNumber: '234567890123' });
    expect(await screen.findByText(/Another Institution of the Society holds this number too/)).toBeVisible();
  });

  it('says a refusal under the field', async () => {
    api.setIdentity.mockRejectedValue(refused(409, 'AADHAAR_DUPLICATE_IN_INSTITUTION'));
    show();
    await opened();
    await press('Change number', numberOf('Aadhaar number'));
    await userEvent.type(field(/^Aadhaar number/), '234567890123');
    await press('Save number', dialog());

    expect(await banner(dialog())).toHaveTextContent(
      'A student of this Institution already has this Aadhaar number.',
    );
  });

  it('is cleared after asking, and the keyboard is not lost', async () => {
    api.setIdentity.mockResolvedValue({ data: {}, warnings: [] });
    show();
    await opened();
    await press('Clear number', numberOf('Aadhaar number'));
    expect(dialog()).toHaveTextContent('Clear the Aadhaar number of Asha Rao?');
    api.get.mockResolvedValue(student({ identity: { aadhaarMasked: null, birthCertificateNumber: null } }));

    await press('Clear number', dialog());

    await dialogGone();
    expect(api.setIdentity).toHaveBeenCalledExactlyOnceWith('st1', { aadhaarNumber: null });
    expect(await screen.findByText('Aadhaar number cleared')).toBeInTheDocument();
    await within(numberOf('Aadhaar number')).findByRole('button', { name: 'Set number' });
    await waitFor(() => expect(numberOf('Aadhaar number').parentElement).toHaveFocus());
    expect(within(numberOf('Aadhaar number')).queryByRole('button', { name: 'Show full number' })).toBeNull();
  });

  it('is shown whole for a reason, and forgotten when closed', async () => {
    api.revealAadhaar.mockResolvedValue('234567890123');
    show();
    await opened();
    await press('Show full number');
    await userEvent.type(field(/^Reason/), 'too short');
    await press('Show number', dialog());
    expect(field(/^Reason/)).toHaveAccessibleDescription('At least 10 characters.');
    expect(api.revealAadhaar).not.toHaveBeenCalled();

    await userEvent.type(field(/^Reason/), ' for the transfer');
    await press('Show number', dialog());

    expect(await within(await screen.findByRole('dialog')).findByText('2345 6789 0123')).toBeVisible();
    expect(api.revealAadhaar).toHaveBeenCalledExactlyOnceWith('st1', 'too short for the transfer');
    await press('Done', dialog());
    await dialogGone();
    expect(screen.queryByText('2345 6789 0123')).toBeNull();
    await press('Show full number');
    expect(field(/^Reason/).value).toBe('');
  });

  it.each([
    ['NOT_SET', 404, 'No Aadhaar number is set for them.'],
    ['REVEAL_LIMIT', 429, /today's limit of ten reveals/],
  ])('says why it is not shown: %s', async (code, status, words) => {
    api.revealAadhaar.mockRejectedValue(refused(status, code));
    show();
    await opened();
    await press('Show full number');
    await userEvent.type(field(/^Reason/), 'Needed for the transfer');
    await press('Show number', dialog());

    expect(await within(dialog()).findByText(words)).toBeInTheDocument();
  });
});

describe('a number that was refused', () => {
  const set = async () => {
    await press('Change number', numberOf('Aadhaar number'));
    await userEvent.type(field(/^Aadhaar number/), '234567890123');
    await press('Save number', dialog());
  };

  it.each([
    ['INVALID_AADHAAR', 422, 'This is not a valid Aadhaar number. Check the twelve digits.'],
    ['NOT_FOUND', 404, 'This student could not be found. They may have been deactivated.'],
  ])('says %s in the app’s words', async (code, status, words) => {
    api.setIdentity.mockRejectedValue(refused(status, code));
    show();
    await opened();

    await set();

    expect(await banner(dialog())).toHaveTextContent(words);
  });

  it('is forgotten with its dialog', async () => {
    api.setIdentity.mockRejectedValue(refused(422, 'INVALID_AADHAAR'));
    show();
    await opened();
    await set();
    await banner(dialog());
    await press('Cancel', dialog());
    await dialogGone();

    await press('Change number', numberOf('Aadhaar number'));

    expect(within(dialog()).queryByText(/not a valid Aadhaar/)).toBeNull();
  });

  it('is said over the question to clear it', async () => {
    api.setIdentity.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await opened();
    await press('Clear number', numberOf('Aadhaar number'));

    await press('Clear number', dialog());

    expect(await banner(dialog())).toHaveTextContent('This student could not be found.');
  });

  it('stops being said under the field once it is typed in', async () => {
    show();
    await opened();
    await press('Change number', numberOf('Aadhaar number'));
    await userEvent.type(field(/^Aadhaar number/), '1234');
    await press('Save number', dialog());
    expect(field(/^Aadhaar number/)).toHaveAccessibleDescription('Check the twelve digits.');

    await userEvent.type(field(/^Aadhaar number/), '5');

    expect(field(/^Aadhaar number/)).not.toHaveAccessibleDescription('Check the twelve digits.');
  });
});

describe('a number dialog over a student deactivated meanwhile', () => {
  it('leaves the keyboard on the number once closed', async () => {
    api.setIdentity.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await opened();
    await press('Change number', numberOf('Aadhaar number'));
    await userEvent.type(field(/^Aadhaar number/), '234567890123');
    api.get.mockResolvedValue(student({ status: 0, placement: null }));
    await press('Save number', dialog());
    expect(await screen.findByText('Deactivated')).toBeInTheDocument();

    await press('Cancel', dialog());

    await dialogGone();
    await waitFor(() => expect(numberOf('Aadhaar number').parentElement).toHaveFocus());
  });
});

describe('the reason for showing a number', () => {
  const ask = async (reason: string) => {
    api.revealAadhaar.mockResolvedValue('234567890123');
    show();
    await opened();
    await press('Show full number');
    expect(field(/^Reason/)).toHaveAttribute('maxlength', '500');
    await userEvent.type(field(/^Reason/), reason);
    await press('Show number', dialog());
  };

  it('does not count the spaces around it', async () => {
    await ask('   short     ');

    expect(field(/^Reason/)).toHaveAccessibleDescription('At least 10 characters.');
    expect(api.revealAadhaar).not.toHaveBeenCalled();
  });

  it('is enough at ten characters, and is sent without the spaces', async () => {
    await ask('  ten chars!  ');

    await within(await screen.findByRole('dialog')).findByText('2345 6789 0123');
    expect(api.revealAadhaar).toHaveBeenCalledExactlyOnceWith('st1', 'ten chars!');
  });
});

describe('the birth certificate number', () => {
  it('starts from the number held, and wants one', async () => {
    api.get.mockResolvedValue(student({ identity: { aadhaarMasked: null, birthCertificateNumber: 'BC-9' } }));
    api.setIdentity.mockResolvedValue({ data: {}, warnings: [] });
    show();
    await opened();
    const certificate = () => numberOf('Birth certificate number');
    expect(within(certificate()).queryByRole('button', { name: 'Show full number' })).toBeNull();
    await press('Change number', certificate());
    expect(field(/^Birth certificate/).value).toBe('BC-9');
    await userEvent.clear(field(/^Birth certificate/));
    await press('Save number', dialog());
    expect(field(/^Birth certificate/)).toHaveAccessibleDescription(/Enter the number as it is written/);

    await userEvent.type(field(/^Birth certificate/), ' BC-10 ');
    await press('Save number', dialog());

    await dialogGone();
    expect(api.setIdentity).toHaveBeenCalledExactlyOnceWith('st1', { birthCertificateNumber: 'BC-10' });
    expect(await screen.findByText('Birth certificate number saved')).toBeInTheDocument();
  });
});

describe('moving a student', () => {
  const open = async () => {
    show();
    await opened();
    await press('Move');
    await within(dialog()).findByRole('combobox', { name: /^Section/ });
  };
  const select = (label: RegExp) =>
    within(dialog()).getByRole<HTMLSelectElement>('combobox', { name: label });

  it('keeps the keyboard in the form after another read of the choices', async () => {
    const choices = await classes.list();
    classes.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    show();
    await opened();
    await press('Move');
    const again = await within(dialog()).findByRole('button', { name: 'Try again' });
    classes.list.mockResolvedValue(choices);
    await userEvent.click(again);

    await within(dialog()).findByRole('combobox', { name: /^Section/ });
    await waitFor(() => expect(dialog()).toContainElement(document.activeElement as HTMLElement));
  });

  it('sends only what changed, with the day chosen', async () => {
    api.move.mockResolvedValue({ data: student(), warnings: ['SECTION_OVER_CAPACITY'] });
    await open();
    expect(dialog()).toHaveTextContent('since 01-06-2026');
    expect(within(dialog()).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.selectOptions(select(/^Section/), 's5b');
    const from = field(/^From/);
    expect(from).toHaveAttribute('min', '2026-06-01');
    expect(from).toHaveAttribute('max', addDays(todayIst(), 1));
    await userEvent.type(from, '2026-07-01');

    await press('Save', dialog());

    await dialogGone();
    expect(api.move).toHaveBeenCalledExactlyOnceWith('st1', {
      sectionId: 's5b',
      rollNumber: undefined,
      effectiveDate: '2026-07-01',
    });
    expect(api.correctClass).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Asha Rao's placement was changed. The section is now over its capacity."),
    ).toBeInTheDocument();
  });

  it('does not move from today when the day is typed in part', async () => {
    await open();
    await userEvent.selectOptions(select(/^Section/), 's5b');
    // As a browser reports it: no value, and bad input.
    Object.defineProperty(field(/^From/), 'validity', { configurable: true, value: { badInput: true } });
    await press('Save', dialog());

    expect(field(/^From/)).toHaveAccessibleDescription('Complete the date, or clear the field.');
    expect(api.move).not.toHaveBeenCalled();
  });

  it('corrects the class for the whole year when another class is chosen', async () => {
    api.correctClass.mockResolvedValue({ data: student(), warnings: [] });
    await open();
    await userEvent.selectOptions(select(/^Class/), 'c6');
    expect(select(/^Section/).value).toBe('');
    expect(within(dialog()).queryByLabelText(/^From/)).toBeNull();
    expect(dialog()).toHaveTextContent('The class is corrected for the whole year');
    expect(within(dialog()).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.selectOptions(select(/^Section/), 's6a');
    await userEvent.clear(field(/^Roll number/));
    await userEvent.type(field(/^Roll number/), '3');

    await press('Save', dialog());

    await dialogGone();
    expect(api.correctClass).toHaveBeenCalledExactlyOnceWith('st1', {
      classId: 'c6',
      sectionId: 's6a',
      rollNumber: '3',
    });
    expect(api.move).not.toHaveBeenCalled();
  });

  it('chooses the section they sit in again when their class is chosen back', async () => {
    await open();
    await userEvent.selectOptions(select(/^Class/), 'c6');
    await userEvent.selectOptions(select(/^Class/), 'c5');

    expect(select(/^Section/).value).toBe('s5a');
    expect(within(dialog()).getByRole('button', { name: 'Save' })).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    ['2026-07-02', 'Attendance was taken for the old section on 02-07-2026'],
    [undefined, 'Attendance was already taken for the old section'],
  ])('says which day’s register stands in the way (%s)', async (attendanceDate, words) => {
    api.move.mockRejectedValue(refused(409, 'ATTENDANCE_TAKEN', { details: { attendanceDate } }));
    await open();
    await userEvent.selectOptions(select(/^Section/), 's5b');
    await press('Save', dialog());

    expect(await banner(dialog())).toHaveTextContent(words);
  });

  it('says a taken roll number under its field', async () => {
    api.move.mockRejectedValue(refused(409, 'ROLL_NUMBER_TAKEN', { field: 'rollNumber' }));
    await open();
    await userEvent.type(field(/^Roll number/), '3');
    await press('Save', dialog());

    await waitFor(() =>
      expect(field(/^Roll number/)).toHaveAccessibleDescription(
        'Another student in this section has this roll number.',
      ),
    );
  });

  it('is not offered to a student with no place', async () => {
    api.get.mockResolvedValue(student({ placement: null }));
    show();
    await opened();

    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move' })).toBeNull();
  });
});

describe('what a move sends and says', () => {
  const open = async (of: Partial<Student> = {}) => {
    api.get.mockResolvedValue(student(of));
    show();
    await opened();
    await press('Move');
    await within(dialog()).findByRole('combobox', { name: /^Section/ });
  };
  const select = (label: RegExp) =>
    within(dialog()).getByRole<HTMLSelectElement>('combobox', { name: label });
  const offered = () =>
    within(select(/^Section/))
      .getAllByRole('option')
      .map((option) => option.textContent);
  const save = () => within(dialog()).getByRole('button', { name: 'Save' });
  const retype = async (roll: string) => {
    await userEvent.clear(field(/^Roll number/));
    if (roll) await userEvent.type(field(/^Roll number/), roll);
  };

  it('offers the sections of the chosen class alone', async () => {
    await open();
    expect(offered()).toEqual(['Not set', 'Class 5 · A', 'Class 5 · B']);

    await userEvent.selectOptions(select(/^Class/), 'c6');

    expect(offered()).toEqual(['Not set', 'Class 6 · A']);
  });

  it('trims the roll number, and sends no day when none is chosen', async () => {
    api.move.mockResolvedValue({ data: student(), warnings: [] });
    await open();
    await retype(' 3 ');

    await press('Save', dialog());

    await dialogGone();
    expect(api.move).toHaveBeenCalledExactlyOnceWith('st1', {
      sectionId: undefined,
      rollNumber: '3',
      effectiveDate: undefined,
    });
    expect(api.move.mock.calls[0]![1]).toHaveProperty('effectiveDate', undefined);
  });

  it('wants a roll number', async () => {
    await open();
    await userEvent.selectOptions(select(/^Section/), 's5b');

    await retype('   ');

    expect(save()).toHaveAttribute('aria-disabled', 'true');
  });

  it('allows no day after the first one of a place that has not begun', async () => {
    const startDate = addDays(todayIst(), 40);
    await open({ placement: { ...student().placement!, startDate } });

    expect(field(/^From/)).toHaveAttribute('max', startDate);
  });

  it('forgets the day when the class is changed', async () => {
    await open();
    await userEvent.type(field(/^From/), '2026-07-01');
    await userEvent.selectOptions(select(/^Class/), 'c6');

    await userEvent.selectOptions(select(/^Class/), 'c5');

    expect(field(/^From/).value).toBe('');
  });

  it.each([
    ['CLASS_UNCHANGED', 422, 'The student is in this class already. Change the section instead.'],
    ['TARGET_CLASS_BELOW_SOURCE', 422, 'The student cannot be put in a class below the one they came from.'],
    ['NO_CURRENT_PLACEMENT', 422, 'The student is not in a class this year.'],
    ['NOT_FOUND', 404, 'This student could not be found. They may have been deactivated.'],
  ])('says %s in the app’s words', async (code, status, words) => {
    api.move.mockRejectedValue(refused(status, code));
    await open();
    await userEvent.selectOptions(select(/^Section/), 's5b');

    await press('Save', dialog());

    expect(await banner(dialog())).toHaveTextContent(words);
  });

  it.each([
    ['sectionId', /^Section/],
    ['classId', /^Class/],
    ['rollNumber', /^Roll number/],
  ])('says a refusal of %s under its field alone', async (name, label) => {
    api.move.mockRejectedValue(refused(400, 'VALIDATION_FAILED', { field: name }));
    await open();
    await userEvent.selectOptions(select(/^Section/), 's5b');

    await press('Save', dialog());

    await waitFor(() => expect(within(dialog()).getByLabelText(label)).toHaveAccessibleDescription(/\S/));
    await banner(dialog());
  });

  it.each([
    ['another class', 'c6', 's6a'],
    ['another section', 'c5', 's5b'],
  ])('leaves them in %s that someone else moved them to meanwhile', async (_, classId, sectionId) => {
    api.move.mockRejectedValueOnce(refused(409, 'ROLL_NUMBER_TAKEN', { field: 'rollNumber' }));
    api.move.mockResolvedValue({ data: student(), warnings: [] });
    show();
    await opened();
    await press('Move');
    await within(dialog()).findByRole('combobox', { name: /^Section/ });
    // Someone else places them while the form is open, and the refusal has the profile read again.
    api.get.mockResolvedValue(student({ placement: { ...student().placement!, classId, sectionId } }));
    await userEvent.clear(field(/^Roll number/));
    await userEvent.type(field(/^Roll number/), '3');
    await press('Save', dialog());
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(field(/^Roll number/)).toHaveAccessibleDescription(/has this roll number/));

    await userEvent.type(field(/^Roll number/), '4');
    await press('Save', dialog());

    await dialogGone();
    expect(api.move).toHaveBeenLastCalledWith('st1', {
      sectionId: undefined,
      rollNumber: '34',
      effectiveDate: undefined,
    });
    expect(api.correctClass).not.toHaveBeenCalled();
  });
});

describe('deactivating a student', () => {
  it('wants a reason, then shows them as deactivated with nothing left to change', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await opened();
    await press('Deactivate');
    expect(dialog()).toHaveTextContent('Deactivate Asha Rao?');
    await press('Deactivate', dialog());
    expect(api.deactivate).not.toHaveBeenCalled();
    await userEvent.click(within(dialog()).getByRole('radio', { name: 'Added by mistake' }));
    api.get.mockResolvedValue(student({ status: 0, placement: null }));

    await press('Deactivate', dialog());

    await dialogGone();
    expect(api.deactivate).toHaveBeenCalledExactlyOnceWith('st1', 2);
    expect(await screen.findByText('Asha Rao deactivated')).toBeInTheDocument();
    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    for (const name of ['Move', 'Deactivate', 'Block parent access', 'Change photo', 'Change number']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    // A number can still be shown for a student who left (STU-11).
    expect(screen.getByRole('button', { name: 'Show full number' })).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('still says why when someone else deactivated them first, over the profile as it now is', async () => {
    api.deactivate.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await opened();
    await press('Deactivate');
    await userEvent.click(within(dialog()).getByRole('radio', { name: 'Left the Institution' }));
    api.get.mockResolvedValue(student({ status: 0, placement: null }));

    await press('Deactivate', dialog());

    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    expect(await banner(dialog())).toHaveTextContent(/They may have been deactivated/);
    await press('Cancel', dialog());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('keeps the keyboard when the profile turns out to be deactivated', async () => {
    api.block.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await opened();
    await press('Block parent access');
    api.get.mockResolvedValue(student({ status: 0, placement: null }));

    await press('Block parent access', dialog());

    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says when someone else deactivated them first', async () => {
    api.deactivate.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await opened();
    await press('Deactivate');
    await userEvent.click(within(dialog()).getByRole('radio', { name: 'Another reason' }));
    await press('Deactivate', dialog());

    expect(await banner(dialog())).toHaveTextContent(/They may have been deactivated/);
  });
});

/** The classes and sections count who sits in them, so a change of that is read again there too. */
describe('the counts of the classes', () => {
  const counted = ['school', 'classes', 'another-list'];
  const stale = (queryClient: QueryClient) => queryClient.getQueryState(counted)?.isInvalidated;

  it.each([
    [
      'a correction of the class',
      async () => {
        await press('Move');
        const select = (name: RegExp) => within(dialog()).findByRole('combobox', { name });
        await select(/^Section/);
        await userEvent.selectOptions(await select(/^Class/), 'c6');
        await userEvent.selectOptions(await select(/^Section/), 's6a');
        await press('Save', dialog());
      },
    ],
    [
      'a deactivation',
      async () => {
        await press('Deactivate');
        await userEvent.click(within(dialog()).getByRole('radio', { name: 'Added by mistake' }));
        await press('Deactivate', dialog());
      },
    ],
  ])('are read again after %s', async (_change, make) => {
    api.correctClass.mockResolvedValue({ data: student(), warnings: [] });
    api.deactivate.mockResolvedValue(null);
    const queryClient = show();
    queryClient.setQueryData(counted, []);
    await opened();
    expect(stale(queryClient)).toBe(false);

    await make();

    await dialogGone();
    expect(stale(queryClient)).toBe(true);
  });
});

describe('the calls', () => {
  it('go where the API says', async () => {
    const data = vi.fn().mockResolvedValue({ value: '234567890123' });
    const request = vi.fn().mockResolvedValue({ data: null, meta: null });
    const students = createStudentsApi({ data, request } as unknown as ApiClient);

    await students.block('st1', true);
    await students.block('st1', false);
    await students.setIdentity('st1', { birthCertificateNumber: null });
    expect(await students.revealAadhaar('st1', 'why it is')).toBe('234567890123');
    await students.move('st1', { rollNumber: '2' });
    await students.correctClass('st1', { classId: 'c', sectionId: 's' });
    await students.deactivate('st1', 3);
    const added = { firstName: 'Ravi', relation: 1 } as Parameters<typeof students.addGuardian>[1];
    await students.addGuardian('st1', added);
    await students.updateGuardian('g1', { version: 2 } as Parameters<typeof students.updateGuardian>[1]);
    await students.removeGuardian('g/1');

    expect(data.mock.calls).toEqual([
      ['students/st1/block', { method: 'POST' }],
      ['students/st1/unblock', { method: 'POST' }],
      ['students/st1/identity/reveal', { method: 'POST', body: { field: 'aadhaar', reason: 'why it is' } }],
      ['students/st1', { method: 'DELETE', query: { reason: 3 } }],
      ['students/st1/guardians', { method: 'POST', body: added }],
      ['guardians/g1', { method: 'PATCH', body: { version: 2 } }],
      ['guardians/g%2F1', { method: 'DELETE' }],
    ]);
    expect(request.mock.calls).toEqual([
      ['students/st1/identity', { method: 'PUT', body: { birthCertificateNumber: null } }],
      ['students/st1/placement', { method: 'PATCH', body: { rollNumber: '2' } }],
      ['students/st1/class', { method: 'PATCH', body: { classId: 'c', sectionId: 's' } }],
    ]);
  });
});
