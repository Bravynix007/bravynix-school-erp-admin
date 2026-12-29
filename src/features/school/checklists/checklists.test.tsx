import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import { formatInstant } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { ChecklistAddScreen } from './checklist-add-screen';
import { ChecklistScreen } from './checklist-screen';
import type * as ApiModule from './checklists-api';
import { createChecklistsApi } from './checklists-api';
import { ChecklistsScreen } from './checklists-screen';
import type { Checklist } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  addPoint: vi.fn(),
  setDone: vi.fn(),
  removePoint: vi.fn(),
  markAllDone: vi.fn(),
}));
vi.mock('./checklists-api', async (original) => ({
  ...(await original<typeof ApiModule>()),
  checklistsApi: api,
}));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/** A checklist of these points, its progress worked out as the server does. */
function checklist(
  points: [string, boolean][] = [
    ['Count chairs', true],
    ['Call the bus', false],
  ],
) {
  const done = points.filter(([, isDone]) => isDone).length;
  const total = points.length;
  return {
    id: 'c1',
    title: 'Annual Day',
    progress: { done, total, percent: total === 0 ? 0 : Math.round((done * 100) / total) },
    status: total > 0 && done === total ? 2 : 1,
    updatedAt: '2026-12-02T04:30:00.000Z',
    items: points.map(([text, isDone], index) => ({ id: `p${index + 1}`, position: index, text, isDone })),
  } satisfies Checklist;
}

const LIST_KEY = ['school', 'checklists', 'list'];
const ONE_KEY = ['school', 'checklists', 'one', 'c1'];

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');
const fieldRefused = (field: string, code: string, message = 'refused') =>
  new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-1', [{ field, code, message }]);
/** What a failure of the server is said with. */
const FAILED = inEnglish('errorWithRequestId', { requestId: 'req-1' });

beforeEach(() => {
  vi.resetAllMocks();
  api.list.mockResolvedValue([checklist()]);
  api.get.mockResolvedValue(checklist());
  api.create.mockResolvedValue(checklist());
  api.rename.mockResolvedValue({ ...checklist(), title: 'Sports Day' });
  api.addPoint.mockResolvedValue(
    checklist([
      ['Count chairs', true],
      ['Call the bus', false],
      ['Buy tape', false],
    ]),
  );
  api.setDone.mockResolvedValue(
    checklist([
      ['Count chairs', true],
      ['Call the bus', true],
    ]),
  );
  api.removePoint.mockResolvedValue(checklist([['Count chairs', true]]));
  api.markAllDone.mockResolvedValue(
    checklist([
      ['Count chairs', true],
      ['Call the bus', true],
    ]),
  );
  api.remove.mockResolvedValue({ id: 'c1' });
});

function open(path: string, Screen: () => React.ReactNode) {
  window.history.replaceState(null, '', path);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <Screen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const noButton = (name: Word) => screen.queryByRole('button', { name: inEnglish(name) });
const box = (name: string) => screen.getByRole('checkbox', { name });
const field = (label: string) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: (text) => text.startsWith(label) });
const dialog = () => within(screen.getByRole('dialog'));
const inDialog = (name: Word) => dialog().getByRole('button', { name: inEnglish(name) });
/** Both presses before the button can show that it is busy. */
const pressTwice = (control: HTMLElement) =>
  act(() => {
    control.click();
    control.click();
  });
const openOne = async (points?: [string, boolean][]) => {
  api.get.mockResolvedValue(checklist(points));
  const client = open('/school/checklists/view?id=c1', ChecklistScreen);
  await screen.findByRole('button', { name: inEnglish('checklistAddPoint') });
  return client;
};
const count = (done: number, total: number) =>
  screen.getByText(inEnglish('checklistProgress', { done, total }));

describe('the calls', () => {
  it('go where API design 9.10 has them', async () => {
    const data = vi.fn();
    const calls = createChecklistsApi({ data } as unknown as ApiClient);
    await calls.list();
    await calls.create({ title: 'a', items: ['b'] });
    await calls.get('c/1');
    await calls.rename('c/1', 'b');
    await calls.remove('c/1');
    await calls.addPoint('c/1', 'b');
    await calls.setDone('c/1', 'p/1', false);
    await calls.removePoint('c/1', 'p/1');
    await calls.markAllDone('c/1');
    expect(data.mock.calls).toEqual([
      ['checklists'],
      ['checklists', { method: 'POST', body: { title: 'a', items: ['b'] } }],
      ['checklists/c%2F1'],
      ['checklists/c%2F1', { method: 'PATCH', body: { title: 'b' } }],
      ['checklists/c%2F1', { method: 'DELETE' }],
      ['checklists/c%2F1/items', { method: 'POST', body: { text: 'b' } }],
      ['checklists/c%2F1/items/p%2F1', { method: 'PATCH', body: { isDone: false } }],
      ['checklists/c%2F1/items/p%2F1', { method: 'DELETE' }],
      ['checklists/c%2F1/mark-all-done', { method: 'POST' }],
    ]);
  });
});

describe('the list', () => {
  it('shows each checklist with how far it is, leading to it', async () => {
    api.list.mockResolvedValue([checklist(), { ...checklist([['Sweep', true]]), id: 'c2', title: 'Hall' }]);
    open('/school/checklists', ChecklistsScreen);
    const rows = await screen.findAllByRole('listitem');

    expect(within(rows[0]!).getByRole('link', { name: 'Annual Day' })).toHaveAttribute(
      'href',
      '/school/checklists/view?id=c1',
    );
    const bar = within(rows[0]!).getByRole('progressbar', {
      name: inEnglish('checklistProgressLabel', { title: 'Annual Day', done: 1, total: 2 }),
    });
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(bar).toHaveAttribute('aria-valuetext', inEnglish('checklistProgress', { done: 1, total: 2 }));
    expect(rows[0]).toHaveTextContent(inEnglish('checklistStatusInProgress'));
    expect(rows[0]).toHaveTextContent(formatInstant('2026-12-02T04:30:00.000Z'));
    expect(rows[1]).toHaveTextContent(inEnglish('checklistStatusCompleted'));
    expect(screen.getByRole('link', { name: inEnglish('checklistsAdd') })).toHaveAttribute(
      'href',
      '/school/checklists/add',
    );
  });

  it('says there is none yet', async () => {
    api.list.mockResolvedValue([]);
    open('/school/checklists', ChecklistsScreen);
    expect(
      await screen.findByRole('heading', { name: inEnglish('checklistsEmptyTitle') }),
    ).toBeInTheDocument();
    expect(screen.getByText(inEnglish('checklistsEmptyMessage'))).toBeInTheDocument();
  });
});

describe('one checklist', () => {
  it('shows its name, how far it is and its points', async () => {
    await openOne();
    expect(screen.getByRole('heading', { level: 1, name: 'Annual Day' })).toBeInTheDocument();
    expect(count(1, 2)).toBeInTheDocument();
    expect(box('Count chairs')).toBeChecked();
    expect(box('Call the bus')).not.toBeChecked();
    // Each Remove point says which point it removes.
    expect(
      screen.getAllByRole('button', { name: inEnglish('checklistRemovePoint') })[1],
    ).toHaveAccessibleDescription('Call the bus');
  });

  it('ticks and unticks a point, showing what the server answers', async () => {
    await openOne();
    await userEvent.click(box('Call the bus'));
    expect(api.setDone).toHaveBeenCalledWith('c1', 'p2', true);
    await waitFor(() => expect(box('Call the bus')).toBeChecked());
    expect(count(2, 2)).toBeInTheDocument();
    expect(screen.getByText(inEnglish('checklistStatusCompleted'))).toBeInTheDocument();

    await userEvent.click(box('Count chairs'));
    expect(api.setDone).toHaveBeenLastCalledWith('c1', 'p1', false);
  });

  it('keeps a tick against a read that was already on its way', async () => {
    const client = await openOne();
    let arrive: (stored: ReturnType<typeof checklist>) => void = () => {};
    api.get.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    void client.invalidateQueries({ queryKey: ONE_KEY });

    await userEvent.click(box('Call the bus'));
    await waitFor(() => expect(box('Call the bus')).toBeChecked());
    await act(async () => {
      arrive(checklist());
      // What a query answers is shown on the next turn of the clock.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(box('Call the bus')).toBeChecked();
    expect(count(2, 2)).toBeInTheDocument();
  });

  it('keeps what it read of one checklist under its own id', async () => {
    const client = await openOne();
    expect(client.getQueryData(ONE_KEY)).toMatchObject({ id: 'c1' });
  });

  it('has the list read again once it is changed, and once it is deleted', async () => {
    const client = await openOne();
    client.setQueryData(LIST_KEY, []);
    await userEvent.click(box('Call the bus'));
    await waitFor(() => expect(client.getQueryState(LIST_KEY)?.isInvalidated).toBe(true));

    client.setQueryData(LIST_KEY, []);
    await userEvent.click(button('checklistDelete'));
    await userEvent.click(inDialog('checklistDeleteConfirm'));
    await waitFor(() => expect(client.getQueryState(LIST_KEY)?.isInvalidated).toBe(true));
    // And it is asked for again, not shown from memory, the next time it is opened.
    expect(client.getQueryState(ONE_KEY)?.isInvalidated).toBe(true);
  });

  it('says so when it could not be read again, over what was read before', async () => {
    const client = await openOne();
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    void client.invalidateQueries({ queryKey: ONE_KEY });

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(box('Call the bus')).toBeInTheDocument();
  });

  it('sends one point for a double press, and drops the complaint once one is typed', async () => {
    await openOne();
    api.addPoint.mockReturnValue(new Promise(() => {}));
    await userEvent.click(button('checklistAddPoint'));
    const point = field(inEnglish('checklistPointLabel'));
    await userEvent.click(inDialog('checklistPointAdd'));
    expect(point).toHaveAccessibleDescription(inEnglish('checklistPointTooShort'));
    await userEvent.type(point, 'Buy tape');
    expect(point).not.toHaveAccessibleDescription();

    pressTwice(inDialog('checklistPointAdd'));
    await waitFor(() => expect(api.addPoint).toHaveBeenCalled());
    expect(api.addPoint).toHaveBeenCalledTimes(1);
  });

  it('deletes once for a double press', async () => {
    await openOne();
    api.remove.mockReturnValue(new Promise(() => {}));
    await userEvent.click(button('checklistDelete'));
    const confirm = inDialog('checklistDeleteConfirm');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(api.remove).toHaveBeenCalled());
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  it('makes one change at a time', async () => {
    await openOne();
    api.setDone.mockReturnValue(new Promise(() => {}));
    fireEvent.click(box('Call the bus'));
    fireEvent.click(box('Call the bus'));
    fireEvent.click(box('Count chairs'));
    await waitFor(() => expect(box('Call the bus')).toHaveAttribute('aria-disabled', 'true'));
    for (const name of ['checklistAddPoint', 'checklistMarkAllDone'] as const) {
      expect(button(name)).toHaveAttribute('aria-disabled', 'true');
    }
    fireEvent.click(button('checklistMarkAllDone'));
    fireEvent.click(screen.getAllByRole('button', { name: inEnglish('checklistRemovePoint') })[0]!);
    expect(api.setDone).toHaveBeenCalledTimes(1);
    expect(api.markAllDone).not.toHaveBeenCalled();
    expect(api.removePoint).not.toHaveBeenCalled();
  });

  it('says why a change was refused, showing the checklist as it now is', async () => {
    await openOne();
    api.setDone.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    api.get.mockResolvedValue(
      checklist([
        ['Count chairs', false],
        ['Call the bus', false],
      ]),
    );
    await userEvent.click(box('Call the bus'));

    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    await waitFor(() => expect(box('Count chairs')).not.toBeChecked());
  });

  it.each([
    ['ticked', () => api.setDone, () => box('Call the bus')],
    [
      'removed',
      () => api.removePoint,
      () => screen.getAllByRole('button', { name: inEnglish('checklistRemovePoint') })[1]!,
    ],
  ])('drops a point %s after it was removed elsewhere', async (_, call, control) => {
    await openOne();
    call().mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.get.mockResolvedValue(checklist([['Count chairs', true]]));
    await userEvent.click(control());

    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call the bus' })).not.toBeInTheDocument(),
    );
    // The checklist is still there, and nothing says otherwise.
    expect(screen.queryByText(inEnglish('errorChecklistNotFound'))).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('says the checklist is gone when a change finds it so', async () => {
    await openOne();
    api.markAllDone.mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await userEvent.click(button('checklistMarkAllDone'));

    expect(await screen.findByText(inEnglish('errorChecklistNotFound'))).toBeInTheDocument();
    expect(noButton('checklistAddPoint')).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('removes a point, keeping the keyboard on the page', async () => {
    await openOne();
    await userEvent.click(screen.getAllByRole('button', { name: inEnglish('checklistRemovePoint') })[1]!);
    expect(api.removePoint).toHaveBeenCalledWith('c1', 'p2');
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call the bus' })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('marks all done, after which it is no longer offered', async () => {
    await openOne();
    await userEvent.click(button('checklistMarkAllDone'));
    expect(api.markAllDone).toHaveBeenCalledWith('c1');
    await waitFor(() => expect(noButton('checklistMarkAllDone')).not.toBeInTheDocument());
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('says it has no points, and offers nothing to mark', async () => {
    await openOne([]);
    expect(screen.getByText(inEnglish('checklistNoPoints'))).toBeInTheDocument();
    expect(noButton('checklistMarkAllDone')).not.toBeInTheDocument();
  });

  it('takes no more than 100 points', async () => {
    await openOne(Array.from({ length: 100 }, (_, index) => [`Point ${index}`, false]));
    expect(button('checklistAddPoint')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('checklistAddPoint'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for a new point and adds it', async () => {
    await openOne();
    await userEvent.click(button('checklistAddPoint'));
    expect(dialog().getByText(inEnglish('checklistAddPointMessage'))).toBeInTheDocument();
    const point = field(inEnglish('checklistPointLabel'));
    expect(point).toHaveAttribute('maxLength', '500');

    await userEvent.type(point, '   ');
    await userEvent.click(inDialog('checklistPointAdd'));
    expect(point).toHaveAccessibleDescription(inEnglish('checklistPointTooShort'));
    expect(api.addPoint).not.toHaveBeenCalled();

    await userEvent.type(point, 'Buy tape ');
    await userEvent.click(inDialog('checklistPointAdd'));
    expect(api.addPoint).toHaveBeenCalledExactlyOnceWith('c1', 'Buy tape');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(box('Buy tape')).toBeInTheDocument();
  });

  it('says under the point that the checklist is full', async () => {
    await openOne();
    api.addPoint.mockRejectedValue(fieldRefused('text', 'TOO_MANY'));
    await userEvent.click(button('checklistAddPoint'));
    await userEvent.type(field(inEnglish('checklistPointLabel')), 'Buy tape');
    await userEvent.click(inDialog('checklistPointAdd'));
    await waitFor(() =>
      expect(field(inEnglish('checklistPointLabel'))).toHaveAccessibleDescription(
        inEnglish('checklistTooManyPoints'),
      ),
    );
    expect(dialog().queryByRole('alert', { name: /refused/ })).not.toBeInTheDocument();
    expect(dialog().queryByText('refused')).not.toBeInTheDocument();
  });

  it('keeps what was typed when the checklist has gone meanwhile', async () => {
    await openOne();
    api.addPoint.mockRejectedValue(refused(404, 'NOT_FOUND'));
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await userEvent.click(button('checklistAddPoint'));
    await userEvent.type(field(inEnglish('checklistPointLabel')), 'Buy tape');
    await userEvent.click(inDialog('checklistPointAdd'));

    await waitFor(() => expect(noButton('checklistDelete')).not.toBeInTheDocument());
    expect(dialog().getByText(inEnglish('errorChecklistNotFound'))).toBeInTheDocument();
    expect(field(inEnglish('checklistPointLabel'))).toHaveValue('Buy tape');

    await userEvent.click(inDialog('cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('renames it', async () => {
    await openOne();
    await userEvent.click(button('checklistRename'));
    const name = field(inEnglish('checklistNameLabel'));
    expect(name).toHaveAttribute('maxLength', '150');
    await userEvent.click(inDialog('checklistRenameConfirm'));
    expect(name).toHaveAccessibleDescription(inEnglish('checklistNameTooShort'));

    await userEvent.type(name, ' Sports Day ');
    await userEvent.click(inDialog('checklistRenameConfirm'));
    expect(api.rename).toHaveBeenCalledExactlyOnceWith('c1', 'Sports Day');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sports Day' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes it after asking, and goes back to the list', async () => {
    await openOne();
    await userEvent.click(button('checklistDelete'));
    expect(dialog().getByText(inEnglish('checklistDeleteMessage'))).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    await userEvent.click(inDialog('checklistDeleteConfirm'));

    expect(await screen.findByText(inEnglish('checklistDeleted'))).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('c1');
    expect(router.replace).toHaveBeenCalledWith('/school/checklists');
    expect(api.get).toHaveBeenCalledOnce();
  });

  it('counts a checklist that is already gone as deleted', async () => {
    await openOne();
    api.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await userEvent.click(button('checklistDelete'));
    await userEvent.click(inDialog('checklistDeleteConfirm'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/checklists'));
  });

  it.each(['/school/checklists/view', '/school/checklists/view?id=gone'])(
    'says a checklist that is not there is gone: %s',
    async (path) => {
      api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
      open(path, ChecklistScreen);
      expect(await screen.findByText(inEnglish('errorChecklistNotFound'))).toBeInTheDocument();
      expect(noButton('checklistDelete')).not.toBeInTheDocument();
    },
  );

  it('offers another try after a failed read, keeping the keyboard', async () => {
    api.get.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open('/school/checklists/view?id=c1', ChecklistScreen);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('checkbox', { name: 'Call the bus' })).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});

describe('adding a checklist', () => {
  const openAdd = () => open('/school/checklists/add', ChecklistAddScreen);
  const title = () => field(inEnglish('checklistFieldTitle'));
  const point = (number: number) => field(inEnglish('checklistPointN', { number }));
  const save = () => userEvent.click(button('formSave'));
  const another = () => userEvent.click(button('checklistAddAnotherPoint'));
  const removers = () =>
    screen.queryAllByRole('button', { name: new RegExp(`^${inEnglish('checklistRemovePoint')}`) });

  it('saves the name and the points that say something, trimmed', async () => {
    openAdd();
    await userEvent.type(title(), '  Annual Day ');
    await userEvent.type(point(1), ' Count chairs ');
    await another();
    // The keyboard goes to the point just added.
    expect(point(2)).toHaveFocus();
    await another();
    await userEvent.type(point(3), 'Call the bus');
    await save();

    expect(await screen.findByText(inEnglish('checklistSaved'))).toBeInTheDocument();
    expect(api.create.mock.calls[0]![0]).toEqual({
      title: 'Annual Day',
      items: ['Count chairs', 'Call the bus'],
    });
    expect(router.replace).toHaveBeenCalledWith('/school/checklists');
  });

  it('asks for a name and at least one point', async () => {
    openAdd();
    await userEvent.type(point(1), '   ');
    await save();
    expect(title()).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(title()).toHaveFocus();
    expect(point(1)).toHaveAccessibleDescription(inEnglish('checklistNeedsPoint'));
    expect(api.create).not.toHaveBeenCalled();

    await userEvent.type(point(1), 'Sweep');
    expect(point(1)).not.toHaveAccessibleDescription();
  });

  it('takes no name of spaces alone, and says what is wrong with the points under the first only', async () => {
    openAdd();
    await userEvent.type(title(), '   ');
    await another();
    await save();
    expect(title()).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(point(1)).toHaveAccessibleDescription(inEnglish('checklistNeedsPoint'));
    expect(point(2)).not.toHaveAccessibleDescription();
    expect(api.create).not.toHaveBeenCalled();

    await userEvent.type(title(), 'Annual Day');
    expect(title()).not.toHaveAccessibleDescription();
  });

  it.each([
    ['TOO_FEW', 'checklistNeedsPoint'],
    ['TOO_MANY', 'checklistTooManyPoints'],
  ] as const)('says %s of the points once, under the first of them', async (code, word) => {
    openAdd();
    await userEvent.type(title(), 'Annual Day');
    await userEvent.type(point(1), 'Sweep');
    api.create.mockRejectedValue(fieldRefused('items', code));
    await save();

    await waitFor(() => expect(point(1)).toHaveAccessibleDescription(inEnglish(word)));
    expect(screen.getAllByText(inEnglish(word))).toHaveLength(1);
    expect(screen.queryByText('refused')).not.toBeInTheDocument();
  });

  it('has the list read again once one is added', async () => {
    const client = openAdd();
    client.setQueryData(LIST_KEY, []);
    await userEvent.type(title(), 'Annual Day');
    await userEvent.type(point(1), 'Sweep');
    await save();
    await waitFor(() => expect(client.getQueryState(LIST_KEY)?.isInvalidated).toBe(true));
  });

  it('removes a point, with the keyboard on the button that adds one', async () => {
    openAdd();
    // The only point cannot be removed.
    expect(removers()).toHaveLength(0);
    await userEvent.type(point(1), 'One');
    await another();
    await userEvent.type(point(2), 'Two');
    await userEvent.click(removers()[0]!);

    expect(point(1)).toHaveValue('Two');
    expect(removers()).toHaveLength(0);
    expect(button('checklistAddAnotherPoint')).toHaveFocus();
  });

  it('keeps to the longest a name and a point may be, and to 100 points', () => {
    openAdd();
    expect(title()).toHaveAttribute('maxLength', '150');
    expect(point(1)).toHaveAttribute('maxLength', '500');
    // Found once: looking for it by its role again over a hundred rows is what a slow machine times out on.
    const add = button('checklistAddAnotherPoint');
    for (let index = 0; index < 99; index += 1) fireEvent.click(add);
    expect(add).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(add);
    expect(removers()).toHaveLength(100);
  });

  it('says what the server refused, under its field or above the buttons', async () => {
    openAdd();
    await userEvent.type(title(), 'Annual Day');
    await userEvent.type(point(1), 'Sweep');
    api.create.mockRejectedValueOnce(fieldRefused('items', 'TOO_MANY'));
    await save();
    await waitFor(() => expect(point(1)).toHaveAccessibleDescription(inEnglish('checklistTooManyPoints')));

    api.create.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await save();
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
    expect(point(1)).toHaveValue('Sweep');
  });

  it('adds one checklist on a double press', async () => {
    openAdd();
    await userEvent.type(title(), 'Annual Day');
    await userEvent.type(point(1), 'Sweep');
    api.create.mockReturnValue(new Promise(() => {}));
    pressTwice(button('formSave'));
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});
