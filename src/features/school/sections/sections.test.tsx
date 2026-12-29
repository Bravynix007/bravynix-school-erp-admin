import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { createSectionsApi } from './sections-api';
import { SectionsScreen } from './sections-screen';
import type { Section } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn() }));
vi.mock('./sections-api', async (original) => ({ ...(await original<object>()), sectionsApi: api }));

const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));

const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: masters } }));

const address = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(address.query),
}));

vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

function section(overrides: Partial<Section> = {}): Section {
  return {
    id: 'sa',
    classId: 'c6',
    predefinedSection: { id: 'pa', code: 'A', name: 'A' },
    displayName: 'A',
    capacity: 40,
    currentStudentCount: 37,
    version: 4,
    ...overrides,
  };
}
const roses = section({
  id: 'sb',
  predefinedSection: { id: 'pb', code: 'B', name: 'B' },
  displayName: 'Roses',
  capacity: null,
  currentStudentCount: null,
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

const newQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function show(queryClient = newQueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <SectionsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const row = (name: string) => rows().find((one) => within(one).queryAllByText(name, { exact: true }).length)!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Sections' });
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const dialog = () => screen.getByRole('dialog');
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const button = (name: string) => within(dialog()).getByRole('button', { name });
const picker = () => within(dialog()).findByRole('combobox', { name: /^Section/ });
const openAdd = async () => {
  await listed();
  await userEvent.click(screen.getByRole('button', { name: 'Add section' }));
  return picker();
};

beforeEach(() => {
  vi.resetAllMocks();
  address.query = 'institution=i1&class=c6';
  classes.list.mockResolvedValue([{ id: 'c6', displayName: 'Class 6' }]);
  masters.mockResolvedValue([
    { id: 'pa', name: 'A' },
    { id: 'pb', name: 'B' },
    { id: 'pc', name: 'C' },
  ]);
  api.list.mockResolvedValue([section(), roses]);
});

describe('the calls', () => {
  it('leaves out what is empty on a new section, and clears the capacity with null on a change', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createSectionsApi({ data } as unknown as ApiClient);
    const typed = { choiceId: 'pc', displayName: ' ', capacity: '' };

    await calls.list('c6');
    await calls.create('c6', typed);
    await calls.create('c6', { choiceId: 'pc', displayName: ' Lilies ', capacity: '45' });
    await calls.update(section(), { ...typed, displayName: ' A1 ' });
    await calls.deactivate('sa');

    expect(JSON.parse(JSON.stringify(data.mock.calls))).toEqual([
      ['classes/c6/sections'],
      ['sections', { method: 'POST', body: { classId: 'c6', predefinedSectionId: 'pc' } }],
      [
        'sections',
        {
          method: 'POST',
          body: { classId: 'c6', predefinedSectionId: 'pc', displayName: 'Lilies', capacity: 45 },
        },
      ],
      ['sections/sa', { method: 'PATCH', body: { version: 4, displayName: 'A1', capacity: null } }],
      ['sections/sa', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('shows each section of the class with its capacity and students', async () => {
    show();
    await listed();
    expect(classes.list).toHaveBeenCalledWith('i1');
    expect(api.list).toHaveBeenCalledWith('c6');
    expect(screen.getByText('Class 6')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Classes' })).toHaveAttribute('href', '/school/classes');
    expect(row('A')).toHaveTextContent('40');
    expect(row('A')).toHaveTextContent('37');
    expect(row('Roses')).toHaveTextContent('B');
    expect(row('Roses')).toHaveTextContent('No capacity set');
    expect(row('Roses')).toHaveTextContent('—');
  });

  it('names the class when it has no section yet', async () => {
    api.list.mockResolvedValue([]);
    show();
    expect(await screen.findByText('Add the sections of Class 6, such as A and B.')).toBeInTheDocument();
  });

  it('says the class is gone when it is not in the list, or its sections are not found', async () => {
    address.query = 'institution=i1&class=gone';
    const { unmount } = show();
    expect(await screen.findByText(/This class could not be found/)).toBeInTheDocument();
    unmount();

    address.query = 'institution=i1&class=c6';
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This class could not be found.');
  });

  it('says so of an address that names no class', () => {
    address.query = '';
    show();
    expect(screen.getByText(/This class could not be found/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Sections' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Classes' })).toHaveAttribute('href', '/school/classes');
    expect(classes.list).not.toHaveBeenCalled();
  });

  it('says an Institution the person no longer reaches was not found, and can try again', async () => {
    classes.list.mockRejectedValueOnce(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await listed();
  });

  it('shows no sections of another class while this one’s are read', async () => {
    classes.list.mockResolvedValue([
      { id: 'c6', displayName: 'Class 6' },
      { id: 'c7', displayName: 'Class 7' },
    ]);
    api.list.mockImplementation((id: string) =>
      id === 'c6' ? Promise.resolve([section()]) : new Promise(() => {}),
    );
    const queryClient = newQueryClient();
    const { unmount } = show(queryClient);
    await listed();
    unmount();

    address.query = 'institution=i1&class=c7';
    show(queryClient);

    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('c7'));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('reads the classes again after a change, for their count of sections', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('Roses', 'Deactivate');
    expect(dialog()).toHaveTextContent('Its name can be used again. Nothing is deleted.');
    await userEvent.click(button('Deactivate'));
    expect(api.deactivate).toHaveBeenCalledWith('sb');
    expect(await screen.findByText('Roses deactivated')).toBeInTheDocument();
    expect(classes.list).toHaveBeenCalledTimes(2);
  });

  it('says why a section with students stays', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'HAS_STUDENTS'));
    show();
    await listed();
    await press('A', 'Deactivate');
    await userEvent.click(button('Deactivate'));
    expect(
      await within(dialog()).findByText('Students are placed in this section. Move them first.'),
    ).toBeVisible();
  });
});

describe('a section’s week', () => {
  it('is opened from its row', async () => {
    address.query = 'institution=i1&class=c6';
    api.list.mockResolvedValue([section()]);
    show();
    await listed();

    const link = within(row('A')).getByRole('link', { name: 'Timetable' });
    expect(link).toHaveAttribute('href', '/school/classes/timetable?institution=i1&class=c6&section=sa');
    // The link of every row reads the same, so each says which section it is of.
    expect(link).toHaveAccessibleDescription('A');
  });
});

describe('adding a section', () => {
  it('offers only the sections the class does not have', async () => {
    api.create.mockResolvedValue(section());
    show();
    const choice = await openAdd();
    expect(
      within(choice)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Choose a section', 'C']);
    await userEvent.selectOptions(choice, 'pc');
    await userEvent.type(field(/^Capacity/), '4a5');
    expect(field(/^Capacity/).value).toBe('45');
    await userEvent.click(button('Save'));
    expect(api.create).toHaveBeenCalledWith('c6', { choiceId: 'pc', displayName: '', capacity: '45' });
    expect(await screen.findByText('Section saved')).toBeInTheDocument();
  });

  it('puts the keyboard on the list to pick from once it is there, and offers no Save before', async () => {
    let answer = (_: unknown) => {};
    masters.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add section' }));
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
    answer([{ id: 'pc', name: 'C' }]);
    expect(await picker()).toHaveFocus();
    expect(button('Save')).not.toHaveAttribute('aria-disabled');
  });

  it('asks for a section and a capacity in range before anything is sent', async () => {
    show();
    await openAdd();
    await userEvent.type(field(/^Capacity/), '40000');
    await userEvent.click(button('Save'));
    expect(within(dialog()).getByText('Choose a section', { selector: 'p' })).toBeInTheDocument();
    expect(within(dialog()).getByText('Use 1 to 32767.')).toBeInTheDocument();
    await userEvent.clear(field(/^Capacity/));
    await userEvent.type(field(/^Capacity/), '0');
    await userEvent.click(button('Save'));
    expect(within(dialog()).getByText('Use 1 to 32767.')).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each([
    ['predefinedSectionId', 'This section is already added to this class.'],
    ['displayName', 'Another section of this class has this name.'],
  ])('says what a taken %s means under its field', async (name, sentence) => {
    api.create.mockRejectedValue(refused(409, 'DUPLICATE', name));
    show();
    await userEvent.selectOptions(await openAdd(), 'pc');
    await userEvent.click(button('Save'));
    expect(await within(dialog()).findByText(sentence)).toBeInTheDocument();
    expect(within(dialog()).getByRole<HTMLSelectElement>('combobox').value).toBe('pc');
  });

  it('keeps a section refused as taken chosen, with the reason under it, once the list shows it', async () => {
    api.create.mockRejectedValue(refused(409, 'DUPLICATE', 'predefinedSectionId'));
    show();
    const choice = await openAdd();
    await userEvent.selectOptions(choice, 'pc');
    // Someone else added it meanwhile: the list read after the refusal has it.
    api.list.mockResolvedValue([
      section(),
      section({ id: 'sc', predefinedSection: { id: 'pc', code: 'C', name: 'C' }, displayName: 'Lilies' }),
    ]);
    await userEvent.click(button('Save'));
    // The page behind the dialog is read again.
    expect(await screen.findByText('Lilies')).toBeInTheDocument();
    expect(choice).toHaveValue('pc');
    expect(choice).toHaveAccessibleDescription('This section is already added to this class.');
  });

  it('says it is the class that is gone', async () => {
    api.create.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await userEvent.selectOptions(await openAdd(), 'pc');
    await userEvent.click(button('Save'));
    expect(await within(dialog()).findByText(/This class could not be found/)).toBeInTheDocument();
  });

  it('says so when the class has every section', async () => {
    masters.mockResolvedValue([{ id: 'pa', name: 'A' }]);
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add section' }));
    expect(
      await within(dialog()).findByText('Every predefined section is already added to this class.'),
    ).toBeInTheDocument();
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
  });

  it('can try again when the sections to choose from could not be read', async () => {
    masters.mockRejectedValueOnce(refused(503, 'SERVICE_UNAVAILABLE'));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add section' }));
    const again = await within(dialog()).findByRole('button', { name: 'Try again' });
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(again);
    expect(await picker()).toBeInTheDocument();
  });
});

describe('editing a section', () => {
  it('starts from what is listed and sends the name and capacity', async () => {
    api.update.mockResolvedValue(section());
    show();
    await listed();
    await press('A', 'Edit');
    expect(screen.getByRole('dialog', { name: 'Edit section' })).toBeInTheDocument();
    expect(within(dialog()).queryByRole('combobox')).not.toBeInTheDocument();
    expect(field(/^Capacity/).value).toBe('40');
    await userEvent.clear(field(/^Capacity/));
    await userEvent.click(button('Save'));
    expect(api.update).toHaveBeenCalledWith(section(), { choiceId: '', displayName: 'A', capacity: '' });
    expect(masters).not.toHaveBeenCalled();
  });

  it('wants a name', async () => {
    show();
    await listed();
    await press('A', 'Edit');
    await userEvent.clear(field(/^Name/));
    await userEvent.click(button('Save'));
    expect(within(dialog()).getByText('This field is required.')).toBeInTheDocument();
    expect(api.update).not.toHaveBeenCalled();
  });
});
