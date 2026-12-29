import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { AcademicYearsScreen } from '../academic-years/academic-years-screen';
import { createTimeSlotsApi } from './time-slots-api';
import { TimeSlotsScreen } from './time-slots-screen';
import type { TimeSlot } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./time-slots-api', async (original) => ({
  ...(await original<object>()),
  timeSlotsApi: api,
}));

const years = vi.hoisted(() => ({ list: vi.fn(), makeCurrent: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));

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

function slot(overrides: Partial<TimeSlot> = {}): TimeSlot {
  return {
    id: 'p1',
    institutionId: 'i1',
    academicYearId: 'y26',
    periodNo: 1,
    label: null,
    startTime: '09:40',
    endTime: '10:20',
    isBreak: false,
    version: 2,
    ...overrides,
  };
}
const lunch = slot({
  id: 'p5',
  periodNo: 5,
  label: 'Lunch',
  startTime: '13:00',
  endTime: '13:40',
  isBreak: true,
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

/** Draws a page, over what `queryClient` has read on the pages before it. */
function show(
  page = <TimeSlotsScreen />,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } }),
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{page}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
/** The row of the period of that name. */
const row = (name: string) => rows().find((one) => within(one).queryByText(name))!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Period timings' });
/** The one alert that says something: the toasts' region is there, empty, all along. */
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const dialog = () => screen.getByRole('dialog');
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const fill = async (entries: [RegExp, string][]) => {
  for (const [label, value] of entries) {
    await userEvent.clear(field(label));
    if (value) await userEvent.type(field(label), value);
  }
};
const add = async () => {
  await listed();
  await userEvent.click(screen.getByRole('button', { name: 'Add period' }));
};
const fillTimes = () =>
  fill([
    [/^Period number/, '2'],
    [/^Starts at/, '10:20'],
    [/^Ends at/, '11:00'],
  ]);
const save = () => userEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  institutions.mockResolvedValue([school('i1', 'Sri Vidya High School')]);
  api.list.mockResolvedValue([slot(), lunch]);
});

describe('the calls', () => {
  it('reads the current year, and sends the version that was read with a change', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createTimeSlotsApi({ data } as unknown as ApiClient);
    const typed = {
      periodNo: '3',
      label: '  ',
      startTime: '11:00',
      endTime: '11:40',
      isBreak: false,
    };

    await calls.list('i1');
    await calls.create('i1', typed);
    await calls.create('i1', { ...typed, label: ' Assembly ', isBreak: true });
    await calls.update(lunch, typed);
    await calls.deactivate('p5');

    const times = { startTime: '11:00', endTime: '11:40' };
    expect(data.mock.calls).toEqual([
      ['timetable/time-slots', { query: { institutionId: 'i1' } }],
      [
        'timetable/time-slots',
        { method: 'POST', body: { institutionId: 'i1', periodNo: 3, ...times, isBreak: false } },
      ],
      [
        'timetable/time-slots',
        {
          method: 'POST',
          body: { institutionId: 'i1', periodNo: 3, ...times, isBreak: true, label: 'Assembly' },
        },
      ],
      // A cleared name is sent as null; the number and the break mark are not sent.
      ['timetable/time-slots/p5', { method: 'PATCH', body: { version: 2, ...times, label: null } }],
      ['timetable/time-slots/p5', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('names each period by its name or its number, and marks a break', async () => {
    show();
    await listed();
    expect(api.list).toHaveBeenCalledWith('i1');
    expect(screen.getByText('The periods of the school day, for the current academic year')).toBeVisible();
    expect(row('Period 1')).toHaveTextContent('09:40 to 10:20');
    expect(row('Period 1')).not.toHaveTextContent('Break');
    expect(row('Lunch')).toHaveTextContent('13:00 to 13:40');
    expect(row('Lunch')).toHaveTextContent('Break');
    expect(within(row('Lunch')).getByRole('button', { name: 'Edit' })).toHaveAccessibleDescription('Lunch');
  });

  it('says so when there is no period yet, and offers the first', async () => {
    api.list.mockResolvedValueOnce([]).mockResolvedValue([slot()]);
    api.create.mockResolvedValue(slot());
    show();
    expect(await screen.findByText('No periods yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add period' }));
    expect(screen.getByRole('dialog', { name: 'Add period' })).toBeInTheDocument();
    await fillTimes();
    await save();
    // The button that was pressed stood in the empty list: the one above the list takes the keyboard.
    await screen.findByRole('table');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add period' })).toHaveFocus());
  });

  it('keeps the periods, and says so, when reading them again fails', async () => {
    api.list.mockResolvedValueOnce([slot()]).mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    api.update.mockResolvedValue(slot());
    show();
    await listed();
    await press('Period 1', 'Edit');
    await save();
    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(screen.getByText('Period 1')).toBeInTheDocument();
  });

  it('says an Institution the person no longer reaches was not found, and reads them again', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    await waitFor(() => expect(institutions).toHaveBeenCalledTimes(2));
  });

  it('says to make a year current where there is none, and reads again when asked', async () => {
    api.list.mockRejectedValueOnce(refused(422, 'CURRENT_YEAR_REQUIRED'));
    show();
    expect(await banner()).toHaveTextContent('This Institution has no current academic year.');
    expect(screen.queryByRole('button', { name: 'Add period' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await listed()).toBeInTheDocument();
  });

  it.each([4, 5])('is not for role %i', (role) => {
    signedIn.roleCode = role;
    show();
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(institutions).not.toHaveBeenCalled();
  });
});

describe('what is kept', () => {
  it('shows no periods of another Institution while this one’s are read', async () => {
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.list.mockImplementation((id: string) =>
      id === 'i1' ? Promise.resolve([lunch]) : new Promise(() => {}),
    );
    show();
    await listed();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(screen.queryByText('Lunch')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i2');
  });

  it('drops the periods once another year is made current', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
    });
    const next = { id: 'y27', name: '2027-2028', isCurrent: false, version: 1 };
    years.list.mockResolvedValue([{ ...next, startDate: '2027-06-01', endDate: '2028-04-30' }]);
    years.makeCurrent.mockResolvedValue(null);

    const before = show(<TimeSlotsScreen />, queryClient);
    await listed();
    before.unmount();

    const between = show(<AcademicYearsScreen />, queryClient);
    await userEvent.click(await screen.findByRole('button', { name: 'Make current' }));
    await waitFor(() => expect(years.list).toHaveBeenCalledTimes(2));
    between.unmount();

    api.list.mockReturnValue(new Promise(() => {}));
    show(<TimeSlotsScreen />, queryClient);
    await screen.findByText('Sri Vidya High School');
    expect(screen.queryByText('Lunch')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});

describe('deactivating a period', () => {
  it('asks first, then does it', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('Period 1', 'Deactivate');
    expect(screen.getByRole('dialog', { name: 'Deactivate Period 1?' })).toHaveTextContent(
      'Nothing is deleted.',
    );
    api.list.mockResolvedValue([lunch]);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(api.deactivate).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('Period deactivated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Period 1')).not.toBeInTheDocument();
    // Its button has gone: the keyboard is not left at the top of the page.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add period' })).toHaveFocus());
  });

  it('keeps the question open with the reason when the timetable uses the period', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'TIME_SLOT_IN_USE'));
    show();
    await listed();
    await press('Lunch', 'Deactivate');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'A timetable entry sits in this period.',
    );
  });
});

describe('adding and editing a period', () => {
  it('adds one', async () => {
    api.create.mockResolvedValue(slot({ id: 'p2', periodNo: 2 }));
    show();
    await add();
    for (const label of [/^Period number/, /^Starts at/, /^Ends at/]) expect(field(label)).toBeRequired();
    await fillTimes();
    await userEvent.click(field(/^This is a break/));
    await save();

    expect(api.create).toHaveBeenCalledWith('i1', {
      periodNo: '2',
      label: '',
      startTime: '10:20',
      endTime: '11:00',
      isBreak: true,
    });
    expect(await screen.findByText('Period saved')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('says what is missing before anything is sent', async () => {
    show();
    await add();
    await save();
    expect(within(dialog()).getAllByText('This field is required.')).toHaveLength(3);
    expect(api.create).not.toHaveBeenCalled();
    await waitFor(() => expect(field(/^Period number/)).toHaveFocus());

    await userEvent.type(field(/^Period number/), 'a2b');
    expect(field(/^Period number/).value).toBe('2');
    expect(within(dialog()).getAllByText('This field is required.')).toHaveLength(2);
  });

  it('keeps the number and the break mark of a period that is edited', async () => {
    api.update.mockResolvedValue(lunch);
    show();
    await listed();
    await press('Lunch', 'Edit');
    expect(screen.getByRole('dialog', { name: 'Edit period' })).toBeInTheDocument();
    expect(field(/^Period number/)).toHaveAttribute('readonly');
    expect(field(/^This is a break/)).toBeDisabled();
    expect(field(/^This is a break/)).toBeChecked();
    await fill([[/^Name/, '']]);
    await save();
    expect(api.update).toHaveBeenCalledWith(lunch, {
      periodNo: '5',
      label: '',
      startTime: '13:00',
      endTime: '13:40',
      isBreak: true,
    });
  });

  it.each([
    ['DUPLICATE', 'periodNo', 'Another period of this year has this number.'],
    ['TIME_SLOT_OVERLAP', 'startTime', 'These times overlap another period of this year.'],
  ])('says what %s means under its field', async (code, name, sentence) => {
    api.create.mockRejectedValue(refused(409, code, name));
    show();
    await add();
    await fillTimes();
    await save();
    expect(await within(dialog()).findByText(sentence, { exact: false })).toBeInTheDocument();
    // Said once, under the field, not again above the buttons.
    expect(within(dialog()).queryByText(code)).not.toBeInTheDocument();
  });

  it('says why a period could not be saved when no field is named', async () => {
    api.create.mockRejectedValue(refused(422, 'CURRENT_YEAR_REQUIRED'));
    show();
    await add();
    await fillTimes();
    await save();
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('no current academic year');

    // A field left empty is said in place of the last refusal, not beside it.
    await userEvent.clear(field(/^Ends at/));
    await save();
    expect(within(dialog()).queryByText(/no current academic year/)).not.toBeInTheDocument();
    expect(within(dialog()).getByText('This field is required.')).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('sends a stale edit back to the list, which has been read again', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('Period 1', 'Edit');
    await save();
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Back to the list' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('sends once however often Save is pressed', async () => {
    api.create.mockReturnValue(new Promise(() => {}));
    show();
    await add();
    await fillTimes();
    await userEvent.dblClick(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});
