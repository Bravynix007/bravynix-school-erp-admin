import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { createGradeBandsApi } from './grade-bands-api';
import { GradeBandsScreen } from './grade-bands-screen';
import type { GradeBand } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./grade-bands-api', async (original) => ({
  ...(await original<object>()),
  gradeBandsApi: api,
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

function band(overrides: Partial<GradeBand> = {}): GradeBand {
  return {
    id: 'a1',
    institutionId: 'i1',
    name: 'A1',
    minPercentage: 91,
    maxPercentage: 100,
    gradePoint: 10,
    description: 'Outstanding',
    version: 2,
    ...overrides,
  };
}
const a2 = band({
  id: 'a2',
  name: 'A2',
  minPercentage: 81,
  maxPercentage: 90.99,
  gradePoint: null,
  description: null,
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <GradeBandsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
/** The row of the band of that name. */
const row = (name: string) => rows().find((one) => within(one).queryByText(name))!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Grade bands' });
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
  await userEvent.click(screen.getByRole('button', { name: 'Add grade band' }));
};
const fillBand = () =>
  fill([
    [/^Grade(?! point)/, 'B1'],
    [/^Lowest percentage/, '71'],
    [/^Highest percentage/, '80.99'],
  ]);
const save = () => userEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  institutions.mockResolvedValue([
    { id: 'i1', name: 'Sri Vidya High School', code: 'SVHS', place: null, boardCode: null, logoUrl: null },
  ]);
  api.list.mockResolvedValue([band(), a2]);
});

describe('the calls', () => {
  it('sends numbers as numbers, leaves out what a new band has none of, and clears with null', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createGradeBandsApi({ data } as unknown as ApiClient);
    const typed = {
      name: ' B1 ',
      minPercentage: '71',
      maxPercentage: '80.99',
      gradePoint: '',
      description: ' ',
    };
    const sent = { name: 'B1', minPercentage: 71, maxPercentage: 80.99 };

    await calls.list('i1');
    await calls.create('i1', typed);
    await calls.create('i1', { ...typed, gradePoint: '8.5', description: ' Good ' });
    await calls.update(band(), typed);
    await calls.deactivate('a1');

    expect(data.mock.calls).toEqual([
      ['grade-bands', { query: { institutionId: 'i1' } }],
      ['grade-bands', { method: 'POST', body: { institutionId: 'i1', ...sent } }],
      [
        'grade-bands',
        { method: 'POST', body: { institutionId: 'i1', ...sent, gradePoint: 8.5, description: 'Good' } },
      ],
      [
        'grade-bands/a1',
        { method: 'PATCH', body: { version: 2, ...sent, gradePoint: null, description: null } },
      ],
      ['grade-bands/a1', { method: 'DELETE' }],
    ]);
    // JSON leaves an undefined field out, which is how "left out" reaches the server.
    expect(JSON.stringify(data.mock.calls[1]![1])).not.toContain('gradePoint');
  });
});

describe('the list', () => {
  it('shows each band with its range, point and description, under the rule', async () => {
    show();
    await listed();
    expect(api.list).toHaveBeenCalledWith('i1');
    expect(screen.getByText(/no two bands may share a value/)).toBeVisible();
    expect(row('A1')).toHaveTextContent('91% to 100%');
    expect(row('A1')).toHaveTextContent('Grade point 10');
    expect(row('A1')).toHaveTextContent('Outstanding');
    expect(row('A2')).toHaveTextContent('81% to 90.99%');
    expect(row('A2')).not.toHaveTextContent('Grade point');
  });

  it('says so when there is no band yet, without the rule', async () => {
    api.list.mockResolvedValue([]);
    show();
    expect(await screen.findByText('No grade bands yet')).toBeInTheDocument();
    expect(screen.queryByText(/no two bands may share a value/)).not.toBeInTheDocument();
  });

  it('says an Institution the person no longer reaches was not found', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
  });
});

describe('what is kept', () => {
  it('shows no bands of another Institution while this one’s are read', async () => {
    const school = (id: string, name: string) => ({
      id,
      name,
      code: id,
      place: null,
      boardCode: null,
      logoUrl: null,
    });
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.list.mockImplementation((id: string) =>
      id === 'i1' ? Promise.resolve([a2]) : new Promise(() => {}),
    );
    show();
    await listed();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i2');
  });
});

describe('deactivating a band', () => {
  it('asks first, then does it', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('A2', 'Deactivate');
    expect(screen.getByRole('dialog', { name: 'Deactivate A2?' })).toHaveTextContent(
      'Results already published keep their grade.',
    );
    api.list.mockResolvedValue([band()]);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(api.deactivate).toHaveBeenCalledWith('a2');
    expect(await screen.findByText('Grade band deactivated')).toBeInTheDocument();
    expect(screen.queryByText('A2')).not.toBeInTheDocument();
  });
});

describe('adding and editing a band', () => {
  it('adds one', async () => {
    api.create.mockResolvedValue(band());
    show();
    await add();
    await fillBand();
    await save();
    expect(api.create).toHaveBeenCalledWith('i1', {
      name: 'B1',
      minPercentage: '71',
      maxPercentage: '80.99',
      gradePoint: '',
      description: '',
    });
    expect(await screen.findByText('Grade band saved')).toBeInTheDocument();
  });

  it('starts an edit from what is listed', async () => {
    api.update.mockResolvedValue(band());
    show();
    await listed();
    await press('A1', 'Edit');
    expect(screen.getByRole('dialog', { name: 'Edit grade band' })).toBeInTheDocument();
    expect(field(/^Lowest percentage/).value).toBe('91');
    expect(field(/^Grade point/).value).toBe('10');
    await save();
    expect(api.update).toHaveBeenCalledWith(band(), {
      name: 'A1',
      minPercentage: '91',
      maxPercentage: '100',
      gradePoint: '10',
      description: 'Outstanding',
    });
  });

  it('takes only what can be a number with two decimals', async () => {
    show();
    await add();
    await userEvent.type(field(/^Lowest percentage/), '-1a00.5.55');
    expect(field(/^Lowest percentage/).value).toBe('100.55');
  });

  it('says what is missing before anything is sent', async () => {
    show();
    await add();
    await save();
    expect(within(dialog()).getAllByText('This field is required.')).toHaveLength(3);
    expect(api.create).not.toHaveBeenCalled();
    await waitFor(() => expect(field(/^Grade(?! point)/)).toHaveFocus());
  });

  it.each([
    [{ low: '.', high: '80', point: '' }, 'Enter a number, such as 90 or 90.5.'],
    [{ low: '101', high: '102', point: '' }, 'Enter a percentage from 0 to 100.'],
    [{ low: '71', high: '101', point: '' }, 'Enter a percentage from 0 to 100, not below the lowest.'],
    [{ low: '71', high: '70', point: '' }, 'Enter a percentage from 0 to 100, not below the lowest.'],
    [{ low: '71', high: '80', point: '11' }, 'Enter a grade point from 0 to 10.'],
    [{ low: '71', high: '80', point: '.' }, 'Enter a number, such as 90 or 90.5.'],
  ])('does not send %o', async ({ low, high, point }, sentence) => {
    show();
    await add();
    await fill([
      [/^Grade(?! point)/, 'B1'],
      [/^Lowest percentage/, low],
      [/^Highest percentage/, high],
      [/^Grade point/, point],
    ]);
    await save();
    expect(within(dialog()).getAllByText(sentence).length).toBeGreaterThan(0);
    expect(api.create).not.toHaveBeenCalled();
  });

  it('sends a band of one percentage, at the ends of the scales', async () => {
    api.create.mockResolvedValue(band());
    show();
    await add();
    await fill([
      [/^Grade(?! point)/, 'O'],
      [/^Lowest percentage/, '100'],
      [/^Highest percentage/, '100'],
      [/^Grade point/, '10'],
    ]);
    await save();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['DUPLICATE', 'name', 'Another grade band of this Institution has this name.'],
    ['GRADE_BAND_OVERLAP', 'minPercentage', 'This range shares a percentage with another grade band.'],
    ['OUT_OF_RANGE', 'maxPercentage', 'Enter a percentage from 0 to 100, not below the lowest.'],
  ])('says what the server’s %s means under its field', async (code, name, sentence) => {
    api.create.mockRejectedValue(refused(409, code, name));
    show();
    await add();
    await fillBand();
    await save();
    expect(await within(dialog()).findByText(sentence, { exact: false })).toBeInTheDocument();
    expect(within(dialog()).queryByText(code)).not.toBeInTheDocument();
  });

  it('sends a stale edit back to the list, which has been read again', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('A1', 'Edit');
    await save();
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Back to the list' }));
    expect(api.list).toHaveBeenCalledTimes(2);
  });
});
