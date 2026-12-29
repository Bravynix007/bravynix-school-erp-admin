import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { createAcademicYearsApi } from './academic-years-api';
import { AcademicYearsScreen } from './academic-years-screen';
import type { AcademicYear } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  makeCurrent: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./academic-years-api', async (original) => ({
  ...(await original<object>()),
  academicYearsApi: api,
}));

const institutions = vi.hoisted(() => vi.fn());
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: { list: institutions } }));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } },
  }),
}));

const school = (id: string, name: string) => ({
  id,
  name,
  code: id,
  place: null,
  boardCode: null,
  logoUrl: null,
});

function year(overrides: Partial<AcademicYear> = {}): AcademicYear {
  return {
    id: 'y26',
    institutionId: 'i1',
    name: '2026-2027',
    startDate: '2026-06-01',
    endDate: '2027-04-30',
    isCurrent: true,
    version: 3,
    ...overrides,
  };
}
const next = year({
  id: 'y27',
  name: '2027-2028',
  startDate: '2027-06-01',
  endDate: '2028-04-30',
  isCurrent: false,
  version: 1,
});

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <AcademicYearsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
/** The row of the year of that name. */
const row = (name: string) => rows().find((one) => within(one).queryByText(name))!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Academic years' });
/** The one alert that says something: the toasts' region is there, empty, all along. */
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const dialog = () => screen.getByRole('dialog');
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const fill = async (name: string, start: string, end: string) => {
  for (const [label, value] of [
    [/^Name/, name],
    [/^Starts on/, start],
    [/^Ends on/, end],
  ] as const) {
    await userEvent.clear(field(label));
    if (value) await userEvent.type(field(label), value);
  }
};
/** The list to pick another Institution from, which holds none until the person does. */
async function unchosen() {
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Institution' })).toHaveValue(''));
  return screen.getByRole('combobox', { name: 'Institution' });
}
const save = () => userEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  institutions.mockResolvedValue([school('i1', 'Sri Vidya High School')]);
  api.list.mockResolvedValue([next, year()]);
});

describe('the calls', () => {
  it('names the Institution, and sends the version that was read with every change', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createAcademicYearsApi({ data } as unknown as ApiClient);
    const fields = { name: '2028-2029', startDate: '2028-06-01', endDate: '2029-04-30' };

    await calls.list('i1');
    await calls.create('i1', fields);
    await calls.update(year(), fields);
    await calls.makeCurrent(next);
    await calls.deactivate('y27');

    expect(data.mock.calls).toEqual([
      ['academic-years', { query: { institutionId: 'i1' } }],
      ['academic-years', { method: 'POST', body: { institutionId: 'i1', ...fields } }],
      ['academic-years/y26', { method: 'PATCH', body: { version: 3, ...fields } }],
      ['academic-years/y27/make-current', { method: 'POST', body: { version: 1 } }],
      ['academic-years/y27', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('shows each year with its days and marks the current one, which cannot be deactivated', async () => {
    show();
    await listed();
    expect(api.list).toHaveBeenCalledWith('i1');
    expect(screen.getByText('Sri Vidya High School')).toBeInTheDocument();
    expect(row('2026-2027')).toHaveTextContent('01-06-2026 to 30-04-2027');
    expect(row('2026-2027')).toHaveTextContent('Current');
    expect(row('2026-2027')).toHaveTextContent('make another year current first');
    expect(
      within(row('2026-2027'))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Edit']);
    expect(
      within(row('2027-2028'))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Edit', 'Make current', 'Deactivate']);
    expect(within(row('2027-2028')).getByRole('button', { name: 'Edit' })).toHaveAccessibleDescription(
      '2027-2028',
    );
  });

  it('follows the Institution that is chosen', async () => {
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.list.mockImplementation(async (id: string) => (id === 'i1' ? [year()] : [next]));
    show();
    await screen.findByText('2026-2027');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(await screen.findByText('2027-2028')).toBeInTheDocument();
    expect(screen.queryByText('2026-2027')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i2');
  });

  it('never shows one Institution’s years for another', async () => {
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.list.mockImplementation((id: string) =>
      id === 'i1' ? Promise.resolve([year()]) : new Promise(() => {}),
    );
    api.makeCurrent.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await screen.findByText('2026-2027');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(screen.queryByText('2026-2027')).not.toBeInTheDocument();
  });

  it('starts afresh for another Institution', async () => {
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.makeCurrent.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('2027-2028', 'Make current');
    await banner();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    await listed();
    expect(screen.queryByText('Someone else changed this.', { exact: false })).not.toBeInTheDocument();
  });

  it('offers no switcher with one Institution', async () => {
    show();
    await listed();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('keeps each date on one line', async () => {
    show();
    await listed();
    expect(screen.getByText('30-04-2027')).toHaveClass('whitespace-nowrap');
  });

  it('says an Institution the person no longer reaches was not found, and waits for another to be picked', async () => {
    institutions
      .mockResolvedValueOnce([school('i1', 'High School'), school('i2', 'College')])
      .mockResolvedValue([school('i2', 'College')]);
    api.list.mockImplementation(async (id: string) => {
      if (id === 'i1') throw refused(404, 'NOT_FOUND');
      return [next];
    });
    show();
    const choice = await unchosen();
    expect(screen.getByText('This Institution could not be found.', { exact: false })).toBeVisible();
    expect(api.list).not.toHaveBeenCalledWith('i2');

    await userEvent.selectOptions(choice, 'i2');
    expect(await screen.findByText('2027-2028')).toBeInTheDocument();
    expect(screen.getByText('College')).toBeInTheDocument();
    expect(
      screen.queryByText('This Institution could not be found.', { exact: false }),
    ).not.toBeInTheDocument();
  });

  it('never moves to another Institution by itself when the one worked on is deactivated', async () => {
    institutions
      .mockResolvedValueOnce([school('i1', 'High School'), school('i2', 'College')])
      .mockResolvedValue([school('i2', 'College')]);
    api.list.mockResolvedValueOnce([year()]).mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await listed();
    await press('2026-2027', 'Edit');
    await save();

    const choice = await unchosen();
    expect(screen.getByText('This Institution could not be found.', { exact: false })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add academic year' })).not.toBeInTheDocument();
    expect(document.activeElement).toContainElement(choice);
  });

  it('says it was not found where it is still listed, over what was read before', async () => {
    api.list.mockResolvedValueOnce([year()]).mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.update.mockResolvedValue(year());
    show();
    await listed();
    await press('2026-2027', 'Edit');
    await save();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(institutions).toHaveBeenCalledTimes(2);
  });

  it('says so when there is no year yet, and offers the first', async () => {
    api.list.mockResolvedValue([]);
    show();
    expect(await screen.findByText('No academic years yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    expect(screen.getByRole('dialog', { name: 'Add academic year' })).toBeInTheDocument();
  });

  it('keeps the years, and says so, when reading them again fails', async () => {
    api.list.mockResolvedValueOnce([year()]).mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    api.update.mockResolvedValue(year());
    show();
    await listed();
    await press('2026-2027', 'Edit');
    await save();
    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(screen.getByText('2026-2027')).toBeInTheDocument();
  });

  it('says why the years could not be read, and reads them again', async () => {
    api.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    expect(await banner()).toHaveTextContent('INTERNAL_ERROR');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await listed()).toBeInTheDocument();
  });

  it('asks for no years where there is no Institution', async () => {
    institutions.mockResolvedValue([]);
    show();
    expect(await screen.findByText('No Institutions yet')).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });

  it.each([4, 5])('is not for role %i', (role) => {
    signedIn.roleCode = role;
    show();
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(institutions).not.toHaveBeenCalled();
  });
});

describe('making a year current', () => {
  it('does it, says so and reads the years again', async () => {
    api.makeCurrent.mockResolvedValue({ ...next, isCurrent: true });
    show();
    await listed();
    api.list.mockResolvedValue([{ ...next, isCurrent: true }, year({ isCurrent: false })]);
    await press('2027-2028', 'Make current');

    expect(api.makeCurrent).toHaveBeenCalledWith(next);
    expect(await screen.findByText('2027-2028 is now the current year')).toBeInTheDocument();
    expect(row('2027-2028')).toHaveTextContent('Current');
    // Its button has gone: the keyboard is not left at the top of the page.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add academic year' })).toHaveFocus());
  });

  it('starts one change at a time', async () => {
    api.makeCurrent.mockReturnValue(new Promise(() => {}));
    show();
    await listed();
    await press('2027-2028', 'Make current');
    await press('2027-2028', 'Make current');
    await press('2027-2028', 'Deactivate');
    expect(api.makeCurrent).toHaveBeenCalledTimes(1);
    expect(within(row('2026-2027')).getByRole('button', { name: 'Edit' })).toHaveAttribute('aria-disabled');
  });

  it('shows only the pressed button as busy', async () => {
    api.list.mockResolvedValue([next, { ...next, id: 'y28', name: '2028-2029' }, year()]);
    api.makeCurrent.mockReturnValue(new Promise(() => {}));
    show();
    await listed();
    await press('2027-2028', 'Make current');
    const button = (name: string) => within(row(name)).getByRole('button', { name: 'Make current' });
    expect(button('2027-2028')).toHaveAttribute('aria-busy', 'true');
    expect(button('2028-2029')).not.toHaveAttribute('aria-busy');
  });

  it.each(['Edit', 'Deactivate'])('no longer says it was refused once %s is started', async (other) => {
    api.makeCurrent.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('2027-2028', 'Make current');
    await banner();
    await press('2027-2028', other);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Someone else changed this.', { exact: false })).not.toBeInTheDocument();
  });

  it('says why it was refused and reads the years again', async () => {
    api.makeCurrent.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('2027-2028', 'Make current');
    expect(await banner()).toHaveTextContent('Someone else changed this.');
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});

describe('deactivating a year', () => {
  it('asks first, then does it', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('2027-2028', 'Deactivate');
    expect(screen.getByRole('dialog', { name: 'Deactivate 2027-2028?' })).toHaveTextContent(
      'Nothing is deleted.',
    );
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(api.deactivate).not.toHaveBeenCalled();

    await press('2027-2028', 'Deactivate');
    api.list.mockResolvedValue([year()]);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(api.deactivate).toHaveBeenCalledWith('y27');
    expect(await screen.findByText('Academic year deactivated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('2027-2028')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add academic year' })).toHaveFocus());
  });

  it('keeps the question open with the reason when it is refused', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'CURRENT_YEAR_LOCKED'));
    show();
    await listed();
    await press('2027-2028', 'Deactivate');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('CURRENT_YEAR_LOCKED');
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('Make another year current first.');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await press('2027-2028', 'Deactivate');
    expect(within(dialog()).queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('adding and editing a year', () => {
  it('adds one to the chosen Institution', async () => {
    api.create.mockResolvedValue(next);
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    for (const label of [/^Name/, /^Starts on/, /^Ends on/]) expect(field(label)).toBeRequired();
    for (const label of [/^Starts on/, /^Ends on/]) {
      expect(field(label)).toHaveAttribute('min', '2000-01-01');
      expect(field(label)).toHaveAttribute('max', '2100-12-31');
    }
    await fill('  2028-2029 ', '2028-06-01', '2029-04-30');
    await save();

    expect(api.create).toHaveBeenCalledWith('i1', {
      name: '2028-2029',
      startDate: '2028-06-01',
      endDate: '2029-04-30',
    });
    expect(await screen.findByText('Academic year saved')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('starts an edit from what is listed', async () => {
    api.update.mockResolvedValue(year());
    show();
    await listed();
    await press('2026-2027', 'Edit');
    expect(screen.getByRole('dialog', { name: 'Edit academic year' })).toBeInTheDocument();
    expect(field(/^Starts on/).value).toBe('2026-06-01');
    await fill('2026-27', '2026-06-01', '2027-04-30');
    await save();
    expect(api.update).toHaveBeenCalledWith(year(), {
      name: '2026-27',
      startDate: '2026-06-01',
      endDate: '2027-04-30',
    });
  });

  it('shows the server’s reasons under their fields, a taken name in the app’s words', async () => {
    api.create.mockRejectedValue(
      new ApiError(409, 'DUPLICATE', 'taken', 'req-2', [
        { field: 'name', code: 'DUPLICATE', message: 'taken' },
        { field: 'endDate', code: 'INVALID', message: 'endDate must be after startDate' },
      ]),
    );
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    await save();

    expect(
      await screen.findByText('Another academic year of this Institution has this name.'),
    ).toBeInTheDocument();
    expect(screen.getByText('endDate must be after startDate')).toBeInTheDocument();
    expect(screen.queryByText('DUPLICATE')).not.toBeInTheDocument();
    await waitFor(() => expect(field(/^Name/)).toHaveFocus());

    await userEvent.type(field(/^Name/), 'x');
    expect(screen.queryByText(/has this name/)).not.toBeInTheDocument();
  });

  it.each([
    ['YEAR_OVERLAP', 'These dates overlap another academic year of this Institution.'],
    ['DUPLICATE', 'Another academic year of this Institution has this name.'],
    ['NOT_FOUND', 'This academic year could not be found.'],
  ])('says what %s means in the form, which can be sent again', async (code, sentence) => {
    api.create.mockRejectedValue(refused(409, code));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    await save();
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(sentence);
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
  });

  it('says a refusal above the buttons when it names a field the form does not have', async () => {
    api.create.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-4', [
        { field: 'name', code: 'INVALID', message: 'name is too long' },
        { field: 'institutionId', code: 'INVALID', message: 'bad id' },
      ]),
    );
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    await save();
    expect(await within(dialog()).findByText('VALIDATION_FAILED')).toBeInTheDocument();
    expect(within(dialog()).getByText('name is too long')).toBeInTheDocument();
  });

  it('sends a stale edit back to the list, which has been read again', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('2026-2027', 'Edit');
    await save();
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Back to the list' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('sends once however often Save is pressed', async () => {
    api.create.mockReturnValue(new Promise(() => {}));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add academic year' }));
    await userEvent.dblClick(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});
