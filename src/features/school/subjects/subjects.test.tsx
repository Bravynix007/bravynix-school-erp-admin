import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { createSubjectsApi } from './subjects-api';
import { SubjectsScreen } from './subjects-screen';
import type { Subject } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./subjects-api', async (original) => ({
  ...(await original<object>()),
  subjectsApi: api,
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } },
  }),
}));

const maths: Subject = { id: 'm', name: 'Mathematics', code: 'MATH', version: 2 };
const drawing: Subject = { id: 'd', name: 'Drawing', code: null, version: 1 };

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <SubjectsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
/** The row of the subject of that name. */
const row = (name: string) => rows().find((one) => within(one).queryByText(name))!;
const press = (name: string, button: string) =>
  userEvent.click(within(row(name)).getByRole('button', { name: button }));
const listed = () => screen.findByRole('table', { name: 'Subjects' });
/** The one alert that says something: the toasts' region is there, empty, all along. */
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const dialog = () => screen.getByRole('dialog');
const field = (label: RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(label);
const add = async () => {
  await listed();
  await userEvent.click(screen.getByRole('button', { name: 'Add subject' }));
};
const save = () => userEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
const addButton = () => screen.getByRole('button', { name: 'Add subject' });

beforeEach(() => {
  vi.resetAllMocks();
  signedIn.roleCode = 3;
  api.list.mockResolvedValue([drawing, maths]);
});

describe('the calls', () => {
  it('trims what was typed, and sends the version that was read with a change', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createSubjectsApi({ data } as unknown as ApiClient);

    await calls.list();
    await calls.create({ name: ' Science ', code: ' ' });
    await calls.create({ name: 'Science', code: ' SCI ' });
    await calls.update(maths, { name: 'Maths', code: '' });
    await calls.deactivate('m');

    expect(data.mock.calls).toEqual([
      ['subjects'],
      ['subjects', { method: 'POST', body: { name: 'Science' } }],
      ['subjects', { method: 'POST', body: { name: 'Science', code: 'SCI' } }],
      // A cleared code is sent as null.
      ['subjects/m', { method: 'PATCH', body: { version: 2, name: 'Maths', code: null } }],
      ['subjects/m', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('shows each subject with its code', async () => {
    show();
    await listed();
    expect(screen.getByText('The subjects every Institution of the Society teaches')).toBeVisible();
    expect(row('Mathematics')).toHaveTextContent('MATH');
    expect(row('Drawing')).toHaveTextContent('—');
    expect(within(row('Drawing')).getByRole('button', { name: 'Edit' })).toHaveAccessibleDescription(
      'Drawing',
    );
  });

  it('says so when there is no subject yet, and offers the first', async () => {
    api.list.mockResolvedValueOnce([]).mockResolvedValue([maths]);
    api.create.mockResolvedValue(maths);
    show();
    expect(await screen.findByText('No subjects yet')).toBeInTheDocument();
    await userEvent.click(addButton());
    await userEvent.type(field(/^Name/), 'Mathematics');
    await save();
    await listed();
    await waitFor(() => expect(addButton()).toHaveFocus());
  });

  it('says why the subjects could not be read, and reads them again', async () => {
    api.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    expect(await banner()).toHaveTextContent('INTERNAL_ERROR');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await listed()).toBeInTheDocument();
  });

  it('keeps the subjects, and says so, when reading them again fails', async () => {
    api.list.mockResolvedValueOnce([maths]).mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    api.update.mockResolvedValue(maths);
    show();
    await listed();
    await press('Mathematics', 'Edit');
    await save();
    expect(await screen.findByText(/Could not refresh/)).toBeInTheDocument();
    expect(screen.getByText('Mathematics')).toBeInTheDocument();
  });

  it.each([4, 5])('is not for role %i', (role) => {
    signedIn.roleCode = role;
    show();
    expect(screen.getByRole('heading', { name: /access to this/ })).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('deactivating a subject', () => {
  it('asks first, then does it and names what it did', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await listed();
    await press('Drawing', 'Deactivate');
    expect(screen.getByRole('dialog', { name: 'Deactivate Drawing?' })).toHaveTextContent(
      'Nothing is deleted.',
    );
    api.list.mockResolvedValue([maths]);
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(api.deactivate).toHaveBeenCalledWith('d');
    expect(await screen.findByText('Drawing deactivated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(addButton()).toHaveFocus());
  });

  it('keeps the question open with the reason when it is refused', async () => {
    api.deactivate.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await listed();
    await press('Drawing', 'Deactivate');
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Deactivate' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('This subject could not be found.');
  });
});

describe('adding and editing a subject', () => {
  it('adds one', async () => {
    api.create.mockResolvedValue(maths);
    show();
    await add();
    expect(field(/^Name/)).toBeRequired();
    expect(field(/^Code/)).not.toBeRequired();
    await userEvent.type(field(/^Name/), 'Science');
    await save();
    expect(api.create).toHaveBeenCalledWith({ name: 'Science', code: '' });
    expect(await screen.findByText('Subject saved')).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('starts an edit from what is listed', async () => {
    api.update.mockResolvedValue(maths);
    show();
    await listed();
    await press('Mathematics', 'Edit');
    expect(screen.getByRole('dialog', { name: 'Edit subject' })).toBeInTheDocument();
    expect(field(/^Code/).value).toBe('MATH');
    await userEvent.clear(field(/^Code/));
    await save();
    expect(api.update).toHaveBeenCalledWith(maths, { name: 'Mathematics', code: '' });
  });

  it.each([
    ['name', 'Another subject has this name.'],
    ['code', 'Another subject has this code.'],
  ])('says a taken %s under its field', async (name, sentence) => {
    api.create.mockRejectedValue(refused(409, 'DUPLICATE', name));
    show();
    await add();
    await save();
    expect(await within(dialog()).findByText(sentence)).toBeInTheDocument();
    expect(within(dialog()).queryByText('DUPLICATE')).not.toBeInTheDocument();
  });

  it('says a refusal that names no field above the buttons', async () => {
    api.create.mockRejectedValue(refused(409, 'DUPLICATE'));
    show();
    await add();
    await save();
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(
      'Another subject has this name or code.',
    );
  });

  it('sends a stale edit back to the list, which has been read again', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('Mathematics', 'Edit');
    await save();
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Back to the list' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('sends once however often Save is pressed', async () => {
    api.create.mockReturnValue(new Promise(() => {}));
    show();
    await add();
    await userEvent.dblClick(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});
