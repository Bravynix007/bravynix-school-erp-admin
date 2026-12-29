import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import type { MasterList } from '../masters/masters-api';
import { createClassesApi } from './classes-api';
import { ClassesScreen } from './classes-screen';
import type { SchoolClass } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  createMany: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./classes-api', async (original) => ({ ...(await original<object>()), classesApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: masters } }));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } },
  }),
}));

const primary = { id: 'cat1', code: 'PRIMARY', name: 'Primary' };
const puc = { id: 'cat2', code: 'PRE_UNIVERSITY', name: 'Pre-University' };

function schoolClass(overrides: Partial<SchoolClass> = {}): SchoolClass {
  return {
    id: 'c6',
    institutionId: 'i1',
    predefinedClass: { id: 'p6', code: 'CLASS_6', name: 'Class 6' },
    category: primary,
    streamName: null,
    displayName: 'Class 6',
    code: 'VI',
    sectionCount: 2,
    version: 3,
    ...overrides,
  };
}
const eleven = schoolClass({
  id: 'c11',
  predefinedClass: { id: 'p11', code: 'PU_1', name: 'PU 1' },
  category: puc,
  streamName: 'PCMC',
  displayName: 'PU 1 PCMC',
  code: null,
  sectionCount: 0,
});

/** The predefined classes of each category; "Pre-primary" is one the Institution does not offer. */
const CLASSES: Record<string, { id: string; name: string }[]> = {
  cat1: [
    { id: 'p6', name: 'Class 6' },
    { id: 'p7', name: 'Class 7' },
    { id: 'p8', name: 'Class 8' },
  ],
  cat2: [{ id: 'p11', name: 'PU 1' }],
  cat3: [{ id: 'p0', name: 'LKG' }],
};

const refused = (status: number, code: string, field?: string) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    field ? [{ field, code, message: 'as the server says' }] : [],
  );

/** With `staleTime`, what was read stays fresh a while, as it does in the app. */
function show({ staleTime = 0 } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <ClassesScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const row = (name: string) => rows().find((one) => within(one).queryByText(name, { exact: true }))!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Classes' });
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const dialog = () => screen.getByRole('dialog');
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const button = (name: string | RegExp) => within(dialog()).getByRole('button', { name });
const box = (name: string) => within(dialog()).getByRole<HTMLInputElement>('checkbox', { name });
const picker = () => within(dialog()).findByRole('combobox', { name: /^Class/ });
const openAdd = async () => {
  await listed();
  await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
  return picker();
};
const openBulk = async () => {
  await listed();
  await userEvent.click(screen.getByRole('button', { name: 'Add several' }));
  await within(dialog()).findByRole('checkbox', { name: 'Class 7' });
};

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  institutions.list.mockResolvedValue([
    { id: 'i1', name: 'Sri Vidya High School', code: 'SVHS', place: null, boardCode: null, logoUrl: null },
  ]);
  institutions.get.mockResolvedValue({ id: 'i1', classesOffered: [primary, puc] });
  masters.mockImplementation(async (list: MasterList) =>
    list.type === 'predefined-classes'
      ? CLASSES[list.classCategoryId]
      : [primary, puc, { id: 'cat3', code: 'PRE_PRIMARY', name: 'Pre-primary' }],
  );
  api.list.mockResolvedValue([schoolClass(), eleven]);
});

describe('the calls', () => {
  it('leaves out what is empty on a new class, and clears the code with null on a change', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createClassesApi({ data } as unknown as ApiClient);
    const typed = { choiceId: 'p7', streamName: ' ', displayName: '', code: ' ' };

    await calls.list('i1');
    await calls.create('i1', typed);
    await calls.create('i1', { choiceId: 'p11', streamName: ' PCMC ', displayName: ' A ', code: ' B ' });
    await calls.createMany('i1', ['p7', 'p8']);
    await calls.update(schoolClass(), { ...typed, displayName: ' Six ' });
    await calls.deactivate('c6');

    // As JSON, which is how "left out" reaches the server.
    expect(JSON.parse(JSON.stringify(data.mock.calls))).toEqual([
      ['classes', { query: { institutionId: 'i1' } }],
      ['classes', { method: 'POST', body: { institutionId: 'i1', predefinedClassId: 'p7' } }],
      [
        'classes',
        {
          method: 'POST',
          body: {
            institutionId: 'i1',
            predefinedClassId: 'p11',
            streamName: 'PCMC',
            displayName: 'A',
            code: 'B',
          },
        },
      ],
      [
        'classes/bulk',
        {
          method: 'POST',
          body: { institutionId: 'i1', classes: [{ predefinedClassId: 'p7' }, { predefinedClassId: 'p8' }] },
        },
      ],
      ['classes/c6', { method: 'PATCH', body: { version: 3, displayName: 'Six', code: null } }],
      ['classes/c6', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('shows each class with its category, sections and code', async () => {
    show();
    await listed();
    expect(api.list).toHaveBeenCalledWith('i1');
    expect(row('Class 6')).toHaveTextContent('Primary');
    expect(row('Class 6')).toHaveTextContent('2 sections');
    expect(row('Class 6')).toHaveTextContent('VI');
    expect(row('PU 1 PCMC')).toHaveTextContent('No sections');
    expect(row('PU 1 PCMC')).toHaveTextContent('—');
    expect(within(row('Class 6')).getByRole('link', { name: 'Sections' })).toHaveAttribute(
      'href',
      '/school/classes/sections?institution=i1&class=c6',
    );
  });

  it('offers only one way to add while there is no class yet, as the app does', async () => {
    api.list.mockResolvedValue([]);
    show();
    expect(await screen.findByText('No classes yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add class' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add several' })).not.toBeInTheDocument();
  });

  it('shows no classes of another Institution while this one’s are read', async () => {
    const school = (id: string, name: string) => ({
      id,
      name,
      code: id,
      place: null,
      boardCode: null,
      logoUrl: null,
    });
    institutions.list.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.list.mockImplementation((id: string) =>
      id === 'i1' ? Promise.resolve([schoolClass()]) : new Promise(() => {}),
    );
    show();
    await listed();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i2');
  });

  it('says why a class with students stays', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'HAS_STUDENTS'));
    show();
    await listed();
    await press('Class 6', 'Deactivate');
    expect(dialog()).toHaveTextContent('Its sections are deactivated with it.');
    await userEvent.click(button('Deactivate'));
    expect(
      await within(dialog()).findByText('Students are placed in this class. Move them first.'),
    ).toBeVisible();
  });

  it('deactivates a class after asking', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('Class 6', 'Deactivate');
    await userEvent.click(button('Deactivate'));
    expect(api.deactivate).toHaveBeenCalledWith('c6');
    expect(await screen.findByText('Class 6 deactivated')).toBeInTheDocument();
  });
});

describe('adding a class', () => {
  it('offers the classes of the categories the Institution offers, under their names', async () => {
    show();
    const choice = await openAdd();
    const groups = within(choice).getAllByRole('group');
    expect(groups.map((group) => group.getAttribute('label'))).toEqual(['Primary', 'Pre-University']);
    expect(within(choice).queryByRole('option', { name: 'LKG' })).not.toBeInTheDocument();
    expect(masters).not.toHaveBeenCalledWith({ type: 'predefined-classes', classCategoryId: 'cat3' });
  });

  it('puts the keyboard on the list to pick from once it is there, and offers no Save before', async () => {
    let answer = (_: unknown) => {};
    institutions.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
    answer({ id: 'i1', classesOffered: [primary, puc] });
    const choice = await picker();
    expect(choice).toHaveFocus();
    expect(button('Save')).not.toHaveAttribute('aria-disabled');
  });

  it('asks for a class before anything is sent, until one is picked', async () => {
    show();
    const choice = await openAdd();
    await userEvent.click(button('Save'));
    expect(within(dialog()).getByText('Choose a class', { selector: 'p' })).toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();
    await userEvent.selectOptions(choice, 'p7');
    expect(within(dialog()).queryByText('Choose a class', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('asks again what can be added each time, since a category may have been ticked since', async () => {
    show({ staleTime: 30_000 });
    await openAdd();
    await userEvent.click(button('Cancel'));
    institutions.get.mockResolvedValue({ id: 'i1', classesOffered: [puc] });
    await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
    const choice = await picker();
    await waitFor(() =>
      expect(within(choice).queryByRole('option', { name: 'Class 7' })).not.toBeInTheDocument(),
    );
    expect(institutions.get).toHaveBeenCalledTimes(2);
  });

  it('asks for a stream only of Pre-University, and sends none of one typed before the change of mind', async () => {
    api.create.mockResolvedValue(schoolClass());
    show();
    const choice = await openAdd();
    expect(within(dialog()).queryByLabelText(/^Stream/)).not.toBeInTheDocument();
    await userEvent.selectOptions(choice, 'p11');
    await userEvent.type(field(/^Stream/), 'PCMB');
    await userEvent.selectOptions(choice, 'p7');
    expect(within(dialog()).queryByLabelText(/^Stream/)).not.toBeInTheDocument();
    await userEvent.click(button('Save'));
    expect(api.create).toHaveBeenCalledWith('i1', {
      choiceId: 'p7',
      streamName: '',
      displayName: '',
      code: '',
    });
    expect(await screen.findByText('Class saved')).toBeInTheDocument();
  });

  it.each([
    ['DUPLICATE', 'predefinedClassId', 409, 'This class is already added to this Institution.'],
    ['DUPLICATE', 'displayName', 409, 'Another class of this Institution has this name.'],
    ['CLASS_NOT_OFFERED', 'predefinedClassId', 422, 'This Institution does not offer'],
  ])('says what %s on %s means under its field', async (code, name, status, sentence) => {
    api.create.mockRejectedValue(refused(status, code, name));
    show();
    await userEvent.selectOptions(await openAdd(), 'p7');
    await userEvent.click(button('Save'));
    expect(await within(dialog()).findByText(sentence, { exact: false })).toBeInTheDocument();
    expect(within(dialog()).queryByText(code)).not.toBeInTheDocument();
  });

  it('says so when the categories offered have no class', async () => {
    institutions.get.mockResolvedValue({ id: 'i1', classesOffered: [] });
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
    expect(await within(dialog()).findByText(/is already added, or needs a stream/)).toBeInTheDocument();
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('Save'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('can try again when what can be added could not be read', async () => {
    institutions.get.mockRejectedValueOnce(refused(503, 'SERVICE_UNAVAILABLE'));
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add class' }));
    const again = await within(dialog()).findByRole('button', { name: 'Try again' });
    expect(within(dialog()).queryByRole('textbox')).not.toBeInTheDocument();
    expect(button('Save')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(again);
    expect(await picker()).toBeInTheDocument();
  });
});

describe('editing a class', () => {
  it('shows which class it is and sends only the name and code', async () => {
    api.update.mockResolvedValue(eleven);
    show();
    await listed();
    await press('PU 1 PCMC', 'Edit');
    expect(dialog()).toHaveTextContent('PU 1 PCMC');
    expect(dialog()).toHaveTextContent('Pre-University');
    expect(within(dialog()).queryByRole('combobox')).not.toBeInTheDocument();
    await userEvent.type(field(/^Code/), 'P1');
    await userEvent.click(button('Save'));
    expect(api.update).toHaveBeenCalledWith(eleven, expect.objectContaining({ code: 'P1' }));
    expect(masters).not.toHaveBeenCalled();
  });

  it('wants a name', async () => {
    show();
    await listed();
    await press('Class 6', 'Edit');
    await userEvent.clear(field(/^Name/));
    await userEvent.click(button('Save'));
    expect(within(dialog()).getByText('This field is required.')).toBeInTheDocument();
    expect(api.update).not.toHaveBeenCalled();
  });
});

describe('adding several', () => {
  it('shows what is added already, leaves streams out, and adds what is ticked in order', async () => {
    api.createMany.mockResolvedValue([]);
    show();
    await openBulk();
    expect(box('Class 6')).toBeDisabled();
    expect(box('Class 6')).toHaveAccessibleDescription('Already added');
    expect(within(dialog()).queryByRole('checkbox', { name: 'PU 1' })).not.toBeInTheDocument();
    expect(button('Add classes')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(box('Class 8'));
    await userEvent.click(box('Class 7'));
    await userEvent.click(button('Add 2 classes'));
    expect(api.createMany).toHaveBeenCalledWith('i1', ['p7', 'p8']);
    expect(await screen.findByText('2 classes added')).toBeInTheDocument();
  });

  it('says when there is nothing left to add this way', async () => {
    institutions.get.mockResolvedValue({ id: 'i1', classesOffered: [puc] });
    show();
    await listed();
    await userEvent.click(screen.getByRole('button', { name: 'Add several' }));
    expect(await within(dialog()).findByText(/is already added, or needs a stream/)).toBeInTheDocument();
    expect(within(dialog()).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('leaves the keyboard on its button after closing, in a browser that gives a click no focus', async () => {
    show();
    await listed();
    const several = screen.getByRole('button', { name: 'Add several' });
    // As Safari does: the dialog then has no control to give the keyboard back to.
    fireEvent.click(several);
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(several).toHaveFocus());
  });

  it('names the class a refusal is about, and reads the list again', async () => {
    api.createMany.mockRejectedValue(refused(409, 'DUPLICATE', 'classes[1].displayName'));
    show();
    await openBulk();
    await userEvent.click(box('Class 7'));
    await userEvent.click(box('Class 8'));
    await userEvent.click(button('Add 2 classes'));
    expect(await banner()).toHaveTextContent('Class 8: Another class of this Institution has this name.');
    expect(api.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('keeps the server’s words for a refusal of its own, and drops a tick that was added meanwhile', async () => {
    api.createMany.mockRejectedValue(refused(400, 'TOO_LONG', 'classes[0].displayName'));
    show();
    await openBulk();
    await userEvent.click(box('Class 7'));
    await userEvent.click(box('Class 8'));
    api.list.mockResolvedValue([
      schoolClass(),
      schoolClass({
        id: 'c7',
        displayName: 'Seven',
        predefinedClass: { id: 'p7', code: 'CLASS_7', name: 'Class 7' },
      }),
    ]);
    await userEvent.click(button('Add 2 classes'));
    expect(await banner()).toHaveTextContent('Class 7: as the server says');
    await waitFor(() => expect(box('Class 7')).toBeDisabled());
    expect(box('Class 7')).not.toBeChecked();
    expect(button('Add 1 class')).not.toHaveAttribute('aria-disabled');
  });

  it('keeps the keyboard on the button when every ticked class was added meanwhile', async () => {
    api.createMany.mockRejectedValue(refused(409, 'DUPLICATE', 'classes[0].predefinedClassId'));
    show();
    await openBulk();
    await userEvent.click(box('Class 7'));
    api.list.mockResolvedValue([
      schoolClass(),
      schoolClass({
        id: 'c7',
        displayName: 'Seven',
        predefinedClass: { id: 'p7', code: 'CLASS_7', name: 'Class 7' },
      }),
    ]);
    await userEvent.click(button('Add 1 class'));
    await waitFor(() => expect(box('Class 7')).toBeDisabled());
    expect(button('Add classes')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Add classes')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(api.createMany).toHaveBeenCalledTimes(1);
  });
});
