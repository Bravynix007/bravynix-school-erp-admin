import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import { formatInstant } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { NoteAddScreen } from './note-add-screen';
import { NoteEditScreen } from './note-edit-screen';
import { NoteScreen } from './note-screen';
import type * as ApiModule from './notes-api';
import { createNotesApi } from './notes-api';
import { NotesScreen } from './notes-screen';
import type { Note, NoteFields } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }));
vi.mock('./notes-api', async (original) => ({
  ...(await original<typeof ApiModule>()),
  notesApi: api,
}));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const note = (overrides: Partial<Note> = {}): Note => ({
  id: 'n1',
  title: 'Parent meeting',
  content: 'Bring the marks register.\nCall the bus driver.',
  isPinned: false,
  createdAt: '2026-12-01T04:30:00.000Z',
  updatedAt: '2026-12-02T04:30:00.000Z',
  ...overrides,
});
const UNTITLED = note({ id: 'n2', title: null, content: 'Chalk for class 4', isPinned: true });

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');
const fieldRefused = (field: string, message: string) =>
  new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-1', [{ field, code: 'TOO_LONG', message }]);

/** What a failure of the server is said with. */
const FAILED = inEnglish('errorWithRequestId', { requestId: 'req-1' });

beforeEach(() => {
  vi.resetAllMocks();
  api.list.mockResolvedValue([UNTITLED, note()]);
  api.create.mockImplementation(async (body: NoteFields) => note({ id: 'n3', ...body }));
  api.update.mockImplementation(async (id: string, body: Partial<Note>) => note({ id, ...body }));
  api.remove.mockResolvedValue({ id: 'n1' });
});

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });

function show(path: string, Screen: () => React.ReactNode, client: QueryClient) {
  window.history.replaceState(null, '', path);
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <Screen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const open = (path: string, Screen: () => React.ReactNode) => {
  const client = newClient();
  show(path, Screen, client);
  return client;
};

const LIST_KEY = ['school', 'notes', 'list'];

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const field = (name: Word) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: (text) => text.startsWith(inEnglish(name)) });
const contentField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /^Note/ });
const save = () => userEvent.click(button('formSave'));
const openNote = async (overrides: Partial<Note> = {}) => {
  api.list.mockResolvedValue([note(overrides)]);
  const client = open('/school/notes/view?id=n1', NoteScreen);
  await screen.findByRole('button', { name: inEnglish('noteDelete') });
  return client;
};
const openEdit = async (overrides: Partial<Note> = {}) => {
  api.list.mockResolvedValue([note(overrides)]);
  open('/school/notes/edit?id=n1', NoteEditScreen);
  await screen.findByRole('button', { name: inEnglish('formSave') });
};
const confirmDelete = async () => {
  await userEvent.click(button('noteDelete'));
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: inEnglish('noteDeleteConfirm') }),
  );
};

describe('the calls', () => {
  it('reads, adds, changes and deletes notes', async () => {
    const data = vi.fn();
    const calls = createNotesApi({ data } as unknown as ApiClient);
    await calls.list();
    await calls.create({ title: null, content: 'a' });
    await calls.update('n/1', { isPinned: true });
    await calls.remove('n/1');
    expect(data.mock.calls).toEqual([
      ['notes'],
      ['notes', { method: 'POST', body: { title: null, content: 'a' } }],
      ['notes/n%2F1', { method: 'PATCH', body: { isPinned: true } }],
      ['notes/n%2F1', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('lists the notes in the order given, each leading to itself', async () => {
    open('/school/notes', NotesScreen);
    const rows = await screen.findAllByRole('listitem');

    expect(rows).toHaveLength(2);
    // One without a title is opened by its text.
    expect(within(rows[0]!).getByRole('link', { name: 'Chalk for class 4' })).toHaveAttribute(
      'href',
      '/school/notes/view?id=n2',
    );
    expect(within(rows[0]!).getByText(inEnglish('notesPinned'))).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('link', { name: 'Parent meeting' })).toHaveAttribute(
      'href',
      '/school/notes/view?id=n1',
    );
    expect(rows[1]).toHaveTextContent('Call the bus driver.');
    expect(rows[1]).toHaveTextContent(formatInstant('2026-12-02T04:30:00.000Z'));
    expect(within(rows[1]!).queryByText(inEnglish('notesPinned'))).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: inEnglish('notesAdd') })).toHaveAttribute(
      'href',
      '/school/notes/add',
    );
  });

  it('says there is none yet', async () => {
    api.list.mockResolvedValue([]);
    open('/school/notes', NotesScreen);
    expect(await screen.findByRole('heading', { name: inEnglish('notesEmptyTitle') })).toBeInTheDocument();
    expect(screen.getByText(inEnglish('notesEmptyMessage'))).toBeInTheDocument();
  });

  it('offers another try after a failed read, keeping the keyboard', async () => {
    api.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open('/school/notes', NotesScreen);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('link', { name: 'Parent meeting' })).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('keeps the notes when they cannot be read again', async () => {
    const client = open('/school/notes', NotesScreen);
    await screen.findByRole('link', { name: 'Parent meeting' });
    api.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await client.invalidateQueries();
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Parent meeting' })).toBeInTheDocument();
  });
});

describe('one note', () => {
  it('shows the title, when it was changed and the text', async () => {
    await openNote();
    expect(screen.getByRole('heading', { level: 1, name: 'Parent meeting' })).toBeInTheDocument();
    expect(
      screen.getByText(inEnglish('noteUpdated', { when: formatInstant('2026-12-02T04:30:00.000Z') })),
    ).toBeInTheDocument();
    expect(screen.getByText(/Bring the marks register/)).toHaveTextContent('Call the bus driver.');
    expect(screen.getByRole('link', { name: inEnglish('noteEdit') })).toHaveAttribute(
      'href',
      '/school/notes/edit?id=n1',
    );
  });

  it('calls one without a title a note', async () => {
    await openNote({ title: null });
    expect(screen.getByRole('heading', { level: 1, name: inEnglish('noteTitle') })).toBeInTheDocument();
  });

  it.each(['/school/notes/view', '/school/notes/view?id=gone', '/school/notes/edit?id=gone'])(
    'says a note that is not there is gone: %s',
    async (path) => {
      open(path, path.includes('edit') ? NoteEditScreen : NoteScreen);
      expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: inEnglish('noteDelete') })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: inEnglish('formSave') })).not.toBeInTheDocument();
    },
  );

  it('offers another try after a failed read, keeping the keyboard', async () => {
    api.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open('/school/notes/view?id=n1', NoteScreen);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('button', { name: inEnglish('noteDelete') })).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('pins and unpins', async () => {
    await openNote();
    api.list.mockResolvedValue([note({ isPinned: true })]);
    await userEvent.click(button('notePin'));
    expect(api.update).toHaveBeenCalledWith('n1', { isPinned: true });

    api.list.mockResolvedValue([note()]);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('noteUnpin') }));
    expect(api.update).toHaveBeenLastCalledWith('n1', { isPinned: false });
    expect(await screen.findByRole('button', { name: inEnglish('notePin') })).toBeInTheDocument();
  });

  it('keeps a pin against a read that was already on its way', async () => {
    const client = await openNote();
    let arrive: (stored: Note[]) => void = () => {};
    api.list.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    void client.invalidateQueries({ queryKey: ['school', 'notes', 'one', 'n1'] });

    await userEvent.click(button('notePin'));
    expect(await screen.findByRole('button', { name: inEnglish('noteUnpin') })).toBeInTheDocument();
    await act(async () => {
      arrive([note()]);
      // What a query answers is shown on the next turn of the clock.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(button('noteUnpin')).toBeInTheDocument();
  });

  it('pins once on a double click', async () => {
    await openNote();
    api.update.mockReturnValue(new Promise(() => {}));
    fireEvent.click(button('notePin'));
    fireEvent.click(button('notePin'));
    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update).toHaveBeenCalledTimes(1);
  });

  it('says why it could not be pinned, and tries again', async () => {
    await openNote();
    api.update.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await userEvent.click(button('notePin'));
    expect(await screen.findByText(FAILED)).toBeInTheDocument();

    await userEvent.click(button('notePin'));
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(FAILED)).not.toBeInTheDocument());
  });

  it('shows that a note deleted elsewhere is gone, once it is pinned', async () => {
    await openNote();
    api.update.mockRejectedValueOnce(refused(404, 'NOT_FOUND'));
    api.list.mockResolvedValue([]);
    await userEvent.click(button('notePin'));
    expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
    expect(screen.queryByText(/Bring the marks register/)).not.toBeInTheDocument();
    // The keyboard was on the pin, which went with the note.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('says a refused pin in the note’s own words while the note can still be read', async () => {
    await openNote();
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await userEvent.click(button('notePin'));
    expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
    expect(button('notePin')).toBeInTheDocument();
  });

  it('keeps the note, and says so, when it cannot be read again', async () => {
    const client = await openNote();
    api.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await client.invalidateQueries();
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText(/Bring the marks register/)).toBeInTheDocument();
  });

  it('shows the note the address names, not the one read before it', async () => {
    const client = newClient();
    api.list.mockResolvedValue([note(), UNTITLED]);
    show('/school/notes/view?id=n1', NoteScreen, client).unmount();
    show('/school/notes/view?id=n2', NoteScreen, client);
    expect(await screen.findByText('Chalk for class 4')).toBeInTheDocument();
    expect(screen.queryByText(/Bring the marks register/)).not.toBeInTheDocument();
  });

  it('has the list read again once the note is pinned, and once it is deleted', async () => {
    const client = await openNote();
    const list = () => client.getQueryState(LIST_KEY)?.isInvalidated;
    client.setQueryData(LIST_KEY, []);
    await userEvent.click(button('notePin'));
    await waitFor(() => expect(list()).toBe(true));

    client.setQueryData(LIST_KEY, []);
    await confirmDelete();
    await waitFor(() => expect(list()).toBe(true));
  });

  it('does not show a deleted note from memory when its address is opened again', async () => {
    const client = newClient();
    const page = show('/school/notes/view?id=n1', NoteScreen, client);
    await screen.findByRole('button', { name: inEnglish('noteDelete') });
    await confirmDelete();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    page.unmount();

    api.list.mockResolvedValue([]);
    show('/school/notes/view?id=n1', NoteScreen, client);
    expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
  });

  it('asks before deleting, and goes back to the list', async () => {
    await openNote();
    await userEvent.click(button('noteDelete'));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(inEnglish('noteDeleteMessage'))).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: inEnglish('cancel') }));
    expect(api.remove).not.toHaveBeenCalled();

    await confirmDelete();
    expect(await screen.findByText(inEnglish('noteDeleted'))).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledWith('n1');
    expect(router.replace).toHaveBeenCalledWith('/school/notes');
    // The page that is closing does not read the deleted note.
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('counts a note that is already gone as deleted', async () => {
    await openNote();
    api.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await confirmDelete();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/notes'));
  });

  it('says why it could not be deleted, and tries again', async () => {
    await openNote();
    api.remove.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await confirmDelete();
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText(FAILED)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();

    await userEvent.click(dialog.getByRole('button', { name: inEnglish('noteDeleteConfirm') }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/notes'));
  });

  it('starts the question clean after a refusal that was given up on', async () => {
    await openNote();
    api.remove.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await confirmDelete();
    const dialog = () => within(screen.getByRole('dialog'));
    await dialog().findByText(FAILED);
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    await userEvent.click(button('noteDelete'));
    expect(dialog().queryByText(FAILED)).not.toBeInTheDocument();
  });
});

describe('adding a note', () => {
  const openAdd = () => open('/school/notes/add', NoteAddScreen);

  it('saves the trimmed title and text, and goes back to the list', async () => {
    openAdd();
    await userEvent.type(field('noteFieldTitle'), '  Trip  ');
    await userEvent.type(contentField(), '  Collect consent forms ');
    await save();

    expect(await screen.findByText(inEnglish('noteSaved'))).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledWith({ title: 'Trip', content: 'Collect consent forms' });
    expect(router.replace).toHaveBeenCalledWith('/school/notes');
  });

  it('sends no title when it is left blank', async () => {
    openAdd();
    await userEvent.type(field('noteFieldTitle'), '   ');
    await userEvent.type(contentField(), 'Chalk');
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledWith({ title: null, content: 'Chalk' }));
  });

  it('asks for the text, and sends nothing without it', async () => {
    openAdd();
    await userEvent.type(contentField(), '   ');
    await save();
    expect(contentField()).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(contentField()).toHaveFocus();
    expect(api.create).not.toHaveBeenCalled();

    await userEvent.type(contentField(), 'Now');
    expect(contentField()).not.toHaveAccessibleDescription();
  });

  it('keeps the text to the longest a note takes', () => {
    openAdd();
    expect(field('noteFieldTitle')).toHaveAttribute('maxLength', '255');
    expect(contentField()).toHaveAttribute('maxLength', '10000');
  });

  it.each([
    ['title', () => field('noteFieldTitle')],
    ['content', () => contentField()],
  ])('says a refusal of the %s once, until it is typed in', async (name, refusedField) => {
    openAdd();
    await userEvent.type(contentField(), 'Chalk');
    api.create.mockRejectedValue(fieldRefused(name, 'Too long.'));
    await save();
    await waitFor(() => expect(refusedField()).toHaveAccessibleDescription('Too long.'));
    expect(screen.queryByText('refused')).not.toBeInTheDocument();

    await userEvent.type(refusedField(), 's');
    expect(refusedField()).not.toHaveAccessibleDescription();
  });

  it('says under a field what the server refused there, and above the buttons what it names elsewhere', async () => {
    openAdd();
    await userEvent.type(contentField(), 'Chalk');
    api.create.mockRejectedValueOnce(fieldRefused('title', 'Too long.'));
    await save();
    await waitFor(() => expect(field('noteFieldTitle')).toHaveAccessibleDescription('Too long.'));
    // Said once, under its field.
    expect(screen.queryByText('refused')).not.toBeInTheDocument();

    api.create.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await save();
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
    expect(contentField()).toHaveValue('Chalk');
  });

  it('adds one note on a double click', async () => {
    openAdd();
    await userEvent.type(contentField(), 'Chalk');
    api.create.mockReturnValue(new Promise(() => {}));
    fireEvent.click(button('formSave'));
    fireEvent.click(button('formSave'));
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});

describe('editing a note', () => {
  /** Edits the note, has the save refused, and leaves the form for the note's page as Cancel does. */
  async function refusedThenLeft(refusal: ApiError, stored: Note[]) {
    const client = newClient();
    const form = show('/school/notes/edit?id=n1', NoteEditScreen, client);
    await screen.findByRole('button', { name: inEnglish('formSave') });
    api.update.mockRejectedValue(refusal);
    api.list.mockResolvedValue(stored);
    await userEvent.type(contentField(), ' Today.');
    await save();
    await waitFor(() => expect(button('formSave')).not.toHaveAttribute('aria-disabled'));
    // The form keeps what was typed.
    expect(contentField().value).toMatch(/Today\.$/);
    form.unmount();
    show('/school/notes/view?id=n1', NoteScreen, client);
  }

  it('reads the note again when a save whose answer was lost is given up on', async () => {
    await refusedThenLeft(refused(500, 'INTERNAL_ERROR'), [note({ content: 'Stored after all' })]);
    expect(await screen.findByText('Stored after all')).toBeInTheDocument();
  });

  it('does not show a note that a save found gone', async () => {
    await refusedThenLeft(refused(404, 'NOT_FOUND'), []);
    expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('noteDelete') })).not.toBeInTheDocument();
  });

  it('starts from the note as it is read now, and takes a title away', async () => {
    await openEdit();
    expect(field('noteFieldTitle')).toHaveValue('Parent meeting');
    expect(contentField()).toHaveValue('Bring the marks register.\nCall the bus driver.');
    expect(screen.getByRole('link', { name: 'Parent meeting' })).toHaveAttribute(
      'href',
      '/school/notes/view?id=n1',
    );

    await userEvent.clear(field('noteFieldTitle'));
    await save();
    expect(await screen.findByText(inEnglish('noteSaved'))).toBeInTheDocument();
    expect(api.update).toHaveBeenCalledWith('n1', {
      title: null,
      content: 'Bring the marks register.\nCall the bus driver.',
    });
    expect(router.replace).toHaveBeenCalledWith('/school/notes/view?id=n1');
  });

  it('says a note deleted meanwhile is gone, keeping what was typed', async () => {
    await openEdit();
    await userEvent.type(contentField(), ' Today.');
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.list.mockResolvedValue([]);
    await save();
    expect(await screen.findByText(inEnglish('errorNoteNotFound'))).toBeInTheDocument();
    // Time enough for a second read, had the refusal asked for one.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(contentField()).toHaveValue('Bring the marks register.\nCall the bus driver. Today.');
  });

  it('can be sent again after a refusal', async () => {
    await openEdit();
    api.update.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await save();
    await screen.findByText(FAILED);
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.update).toHaveBeenCalledTimes(2);
  });

  it('starts from a fresh read, although the note was read a moment ago', async () => {
    const client = newClient();
    client.setQueryData(['school', 'notes', 'one', 'n1'], note({ content: 'Old words' }));
    show('/school/notes/edit?id=n1', NoteEditScreen, client);
    await screen.findByRole('button', { name: inEnglish('formSave') });
    expect(contentField()).toHaveValue('Bring the marks register.\nCall the bus driver.');
  });
});
