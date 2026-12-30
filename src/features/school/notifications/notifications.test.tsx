import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import { setLanguage } from '@/words/language';
import { WordsProvider } from '@/words/words';
import { InboxScreen } from './inbox-screen';
import { NotificationBell } from './notification-bell';
import { createNotificationsApi } from './notifications-api';
import { SettingsScreen } from './settings-screen';
import type { Notice } from './types';

const notificationsApi = vi.hoisted(() => ({
  inbox: vi.fn(),
  unreadCount: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
  clear: vi.fn(),
  settings: vi.fn(),
  setPush: vi.fn(),
}));
vi.mock('./notifications-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  notificationsApi,
}));

const announcements = vi.hoisted(() => ({ audiences: vi.fn(), send: vi.fn() }));
vi.mock('../announcements/announcements-api', () => ({ announcementsApi: announcements }));

const OWNER = 2;
const ADMIN = 3;
const TEACHER = 4;
const PARENT = 5;

function notice(overrides: Partial<Notice> = {}): Notice {
  return {
    id: 'n1',
    createdAt: '2026-12-28T04:45:00.000Z',
    category: 8,
    title: 'School closed on Friday',
    body: 'The road to the school is being repaired.',
    senderDisplayName: 'R. Nair',
    isRead: false,
    ...overrides,
  };
}

const page = (items: Notice[], nextCursor: string | null = null) => ({ items, nextCursor });
const serverError = () => new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong', null);

/** Cached as the app caches (app/providers.tsx), so a screen reads again only where it asks to. */
const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false } },
  });

function renderWith(node: ReactNode, queryClient = newClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <WordsProvider>{node}</WordsProvider>
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const rows = () => within(screen.getByRole('tabpanel')).queryAllByRole('listitem');

beforeEach(() => {
  vi.clearAllMocks();
  notificationsApi.unreadCount.mockResolvedValue(0);
});

afterEach(() => {
  setLanguage('en');
  vi.useRealTimers();
});

describe('the calls', () => {
  const client = (answer: object) => {
    const request = vi.fn().mockResolvedValue(answer);
    const data = vi.fn().mockResolvedValue((answer as { data: unknown }).data);
    return { request, data, api: createNotificationsApi({ request, data } as unknown as ApiClient) };
  };

  it('reads a page of a tab and the cursor of the next one', async () => {
    const more = client({ data: [notice()], meta: { limit: 20, nextCursor: 'c2', hasMore: true } });
    await expect(more.api.inbox(2, 'c1')).resolves.toEqual({ items: [notice()], nextCursor: 'c2' });
    expect(more.request).toHaveBeenCalledWith('notifications', { query: { tab: 2, cursor: 'c1' } });

    const last = client({ data: [], meta: { limit: 20, nextCursor: null, hasMore: false } });
    await expect(last.api.inbox(1)).resolves.toEqual({ items: [], nextCursor: null });
  });

  it('does not take an answer with no list', async () => {
    const empty = client({ data: null, meta: null, requestId: 'r1' });
    await expect(empty.api.inbox(1)).rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' });
  });

  it('switches one category and answers all of them', async () => {
    const categories = [{ category: 3, pushEnabled: false }];
    const put = client({ data: { categories } });
    await expect(put.api.setPush({ category: 3, pushEnabled: false })).resolves.toEqual(categories);
    expect(put.data).toHaveBeenCalledWith('me/notification-preferences', {
      method: 'PUT',
      body: { categories },
    });
  });

  it('names the tab it changes', async () => {
    const done = client({ data: null });
    await done.api.markAllRead(3);
    await done.api.clear(4);
    expect(done.data).toHaveBeenNthCalledWith(1, 'notifications/read-all', {
      method: 'POST',
      query: { tab: 3 },
    });
    expect(done.data).toHaveBeenNthCalledWith(2, 'notifications', { method: 'DELETE', query: { tab: 4 } });
  });
});

describe('the bell', () => {
  it.each([
    [3, '3', 'Notifications, 3 unread'],
    [10, '9+', 'Notifications, 10 unread'],
  ])('shows %i unread as %s', async (count, badge, name) => {
    notificationsApi.unreadCount.mockResolvedValue(count);
    renderWith(<NotificationBell />);
    const bell = await screen.findByRole('link', { name });
    expect(bell).toHaveTextContent(badge);
    expect(bell).toHaveAttribute('href', '/school/notifications');
  });

  it('has no badge when nothing is unread or the count cannot be read', async () => {
    notificationsApi.unreadCount.mockRejectedValue(serverError());
    renderWith(<NotificationBell />);
    await waitFor(() => expect(notificationsApi.unreadCount).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: 'Notifications' })).toHaveTextContent('');
  });

  it('reads the count again when it is drawn again and on coming back to the window', async () => {
    notificationsApi.unreadCount.mockResolvedValue(1);
    const queryClient = newClient();
    const first = renderWith(<NotificationBell />, queryClient);
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });
    first.unmount();
    renderWith(<NotificationBell />, queryClient);
    await waitFor(() => expect(notificationsApi.unreadCount).toHaveBeenCalledTimes(2));
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(notificationsApi.unreadCount).toHaveBeenCalledTimes(3));
    focusManager.setFocused(undefined);
  });

  it('reads the count again every minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    notificationsApi.unreadCount.mockResolvedValueOnce(1).mockResolvedValue(2);
    renderWith(<NotificationBell />);
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(await screen.findByRole('link', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
  });
});

describe('the inbox', () => {
  it.each([
    [OWNER, ['Only for you', 'All', 'All teachers', 'All students']],
    [TEACHER, ['Only for you', 'All', 'All teachers']],
    [PARENT, ['Only for you', 'All', 'All students']],
  ])('gives role %i its tabs', async (roleCode, tabs) => {
    notificationsApi.inbox.mockResolvedValue(page([]));
    renderWith(<InboxScreen roleCode={roleCode} />);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent?.trim())).toEqual(tabs);
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(notificationsApi.inbox).toHaveBeenCalledWith(1, undefined);
    expect(button('Mark all as read')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Clear all')).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([OWNER, ADMIN, TEACHER])('lets role %i write a notice', async (roleCode) => {
    notificationsApi.inbox.mockResolvedValue(page([]));
    announcements.audiences.mockReturnValue(new Promise(() => {}));
    // The send form says when a notice has gone, so it needs where to say it.
    renderWith(
      <ToastProvider>
        <InboxScreen roleCode={roleCode} />
      </ToastProvider>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(announcements.audiences).not.toHaveBeenCalled();
    await userEvent.click(button('Send notification'));
    const dialog = screen.getByRole('dialog', { name: 'Send notification' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives a parent nothing to write with', async () => {
    notificationsApi.inbox.mockResolvedValue(page([]));
    renderWith(<InboxScreen roleCode={PARENT} />);
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send notification' })).not.toBeInTheDocument();
  });

  it('lists a notice with who sent it and when', async () => {
    notificationsApi.inbox.mockResolvedValue(
      page([notice(), notice({ id: 'n2', title: 'Fee reminder', senderDisplayName: null, isRead: true })]),
    );
    renderWith(<InboxScreen roleCode={PARENT} />);
    const [first, second] = await waitFor(() => {
      expect(rows()).toHaveLength(2);
      return rows();
    });
    expect(first).toHaveTextContent('From: R. Nair · 28-12-2026 10:15');
    expect(within(first!).getByRole('button')).toHaveTextContent('Unread');
    expect(second).toHaveTextContent('28-12-2026 10:15');
    expect(second).not.toHaveTextContent('From:');
    expect(within(second!).queryByRole('button')).not.toBeInTheDocument();
  });

  it('marks a pressed notice read and keeps the keyboard on it', async () => {
    notificationsApi.inbox.mockResolvedValue(page([notice()]));
    notificationsApi.markRead.mockResolvedValue(notice({ isRead: true }));
    renderWith(<InboxScreen roleCode={PARENT} />);
    await userEvent.click(await screen.findByRole('button', { name: /School closed/ }));
    await waitFor(() => expect(screen.queryByText('Unread')).not.toBeInTheDocument());
    expect(notificationsApi.markRead).toHaveBeenCalledWith('n1');
    expect(rows()[0]).toHaveFocus();
    expect(notificationsApi.inbox).toHaveBeenCalledTimes(1);
  });

  it('reads the list again when the notice is gone', async () => {
    notificationsApi.inbox.mockResolvedValueOnce(page([notice()])).mockResolvedValue(page([]));
    notificationsApi.markRead.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Not found', null));
    renderWith(<InboxScreen roleCode={PARENT} />);
    await userEvent.click(await screen.findByRole('button', { name: /School closed/ }));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('marks the whole tab read and reads it again', async () => {
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()]))
      .mockResolvedValue(page([notice({ isRead: true })]));
    notificationsApi.markAllRead.mockResolvedValue(null);
    renderWith(<InboxScreen roleCode={OWNER} />);
    await screen.findByText('School closed on Friday');
    await userEvent.click(button('Mark all as read'));
    await waitFor(() => expect(screen.queryByText('Unread')).not.toBeInTheDocument());
    expect(notificationsApi.markAllRead).toHaveBeenCalledWith(1);
  });

  it('clears a tab only after asking', async () => {
    notificationsApi.inbox.mockResolvedValueOnce(page([notice()])).mockResolvedValue(page([]));
    notificationsApi.clear.mockResolvedValue(null);
    renderWith(<InboxScreen roleCode={OWNER} />);
    await screen.findByText('School closed on Friday');

    await userEvent.click(button('Clear all'));
    const question = screen.getByRole('dialog', { name: 'Clear notifications?' });
    expect(question).toHaveTextContent('Every notification in "Only for you" is deleted for good.');
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    expect(notificationsApi.clear).not.toHaveBeenCalled();

    await userEvent.click(button('Clear all'));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear' }));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(notificationsApi.clear).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says why a change was refused, on that tab only', async () => {
    notificationsApi.inbox.mockResolvedValue(page([notice()]));
    notificationsApi.markAllRead.mockRejectedValue(serverError());
    renderWith(<InboxScreen roleCode={OWNER} />);
    await screen.findByText('School closed on Friday');
    await userEvent.click(button('Mark all as read'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'All teachers' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(notificationsApi.inbox).toHaveBeenLastCalledWith(3, undefined));
  });

  it('loads more after the last one, and tries again when that fails', async () => {
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()], 'c2'))
      .mockRejectedValueOnce(serverError())
      .mockResolvedValue(page([notice({ id: 'n2', title: 'Sports day' })]));
    renderWith(<InboxScreen roleCode={TEACHER} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    await userEvent.click(button('Try again'));
    expect(await screen.findByText('Sports day')).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
    expect(notificationsApi.inbox).toHaveBeenLastCalledWith(1, 'c2');
    expect(screen.queryByRole('button', { name: /Load more|Try again/ })).not.toBeInTheDocument();
  });

  it('offers to try again when the list cannot be read', async () => {
    notificationsApi.inbox.mockRejectedValueOnce(serverError()).mockResolvedValue(page([notice()]));
    renderWith(<InboxScreen roleCode={OWNER} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('School closed on Friday')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reads in the language of the page', async () => {
    notificationsApi.inbox.mockResolvedValue(page([]));
    setLanguage('hi');
    renderWith(<InboxScreen roleCode={OWNER} />);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('Notifications'),
    );
  });
});

describe('the bell beside the inbox', () => {
  const both = (queryClient = newClient()) =>
    renderWith(
      <>
        <NotificationBell />
        <InboxScreen roleCode={OWNER} />
      </>,
      queryClient,
    );

  it.each([
    ['a notice is read', async () => userEvent.click(screen.getByRole('button', { name: /School closed/ }))],
    ['all are marked read', async () => userEvent.click(button('Mark all as read'))],
    [
      'the tab is cleared',
      async () => {
        await userEvent.click(button('Clear all'));
        await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear' }));
      },
    ],
  ])('counts again once %s', async (_, act) => {
    notificationsApi.unreadCount.mockResolvedValueOnce(1).mockResolvedValue(0);
    notificationsApi.inbox.mockResolvedValue(page([notice()]));
    notificationsApi.markRead.mockResolvedValue(notice({ isRead: true }));
    notificationsApi.markAllRead.mockResolvedValue(null);
    notificationsApi.clear.mockResolvedValue(null);
    both();
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });
    await screen.findByText('School closed on Friday');
    await act();
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('shows a new notice when the count goes up, and when the bell is pressed', async () => {
    notificationsApi.unreadCount.mockResolvedValueOnce(1).mockResolvedValue(2);
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()]))
      .mockResolvedValueOnce(page([notice({ id: 'n2', title: 'Sports day' }), notice()]))
      .mockResolvedValue(
        page([notice({ id: 'n3', title: 'Fee reminder' }), notice({ id: 'n2', title: 'Sports day' })]),
      );
    const queryClient = newClient();
    both(queryClient);
    await screen.findByText('School closed on Friday');
    await screen.findByRole('link', { name: 'Notifications, 1 unread' });

    await act(() => queryClient.refetchQueries({ queryKey: ['school', 'unread-count'] }));
    expect(await screen.findByText('Sports day')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Notifications, 2 unread' }));
    expect(await screen.findByText('Fee reminder')).toBeInTheDocument();
  });

  it('keeps the list and says so when reading it again fails', async () => {
    notificationsApi.inbox.mockResolvedValueOnce(page([notice()])).mockRejectedValue(serverError());
    both();
    await screen.findByText('School closed on Friday');
    await userEvent.click(screen.getByRole('link', { name: 'Notifications' }));
    expect(await screen.findByText('Could not refresh. Showing what was loaded before.')).toBeInTheDocument();
    expect(screen.getByText('School closed on Friday')).toBeInTheDocument();
  });
});

describe('the inbox read a page at a time', () => {
  it.each([
    ['the last page', null],
    ['a page with more after it', 'c3'],
  ])('puts the keyboard on the first new notice of %s', async (_, nextCursor) => {
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()], 'c2'))
      .mockResolvedValue(
        page(
          [notice({ id: 'n2', title: 'Sports day' }), notice({ id: 'n3', title: 'Fee reminder' })],
          nextCursor,
        ),
      );
    renderWith(<InboxScreen roleCode={OWNER} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(rows()[1]).toHaveFocus());
  });

  it('leaves the keyboard where the person has moved it meanwhile', async () => {
    let answer: (next: object) => void = () => {};
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()], 'c2'))
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWith(<InboxScreen roleCode={OWNER} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    const tab = screen.getByRole('tab', { name: 'Only for you' });
    act(() => tab.focus());
    await act(async () => answer(page([notice({ id: 'n2', title: 'Sports day' })])));
    expect(await screen.findByText('Sports day')).toBeInTheDocument();
    expect(tab).toHaveFocus();
  });

  it('reads a tab anew on coming back to it', async () => {
    notificationsApi.inbox
      .mockResolvedValueOnce(page([notice()]))
      .mockResolvedValueOnce(page([]))
      .mockResolvedValue(page([notice({ id: 'n2', title: 'Sports day' })]));
    renderWith(<InboxScreen roleCode={OWNER} />);
    await screen.findByText('School closed on Friday');
    await userEvent.click(screen.getByRole('tab', { name: 'All' }));
    await screen.findByText('Nothing here yet');
    await userEvent.click(screen.getByRole('tab', { name: 'Only for you' }));
    expect(await screen.findByText('Sports day')).toBeInTheDocument();
    expect(screen.queryByText('School closed on Friday')).not.toBeInTheDocument();
  });
});

describe('the alert settings', () => {
  const stored = [
    { category: 3, pushEnabled: true },
    { category: 4, pushEnabled: false },
  ];
  const toggle = (name: string) => screen.getByRole('switch', { name });

  it.each([
    [OWNER, ['Events and holidays', 'Fees', 'Marks sheets', 'Announcements', 'AI reports', 'Platform dues']],
    [
      ADMIN,
      ['Events and holidays', 'Fees', 'Admission follow-ups', 'Marks sheets', 'Announcements', 'AI reports'],
    ],
    [
      TEACHER,
      ['Events and holidays', 'Exam datesheets and results', 'Admission follow-ups', 'Announcements'],
    ],
    [
      PARENT,
      ['Attendance', 'Diary', 'Events and holidays', 'Exam datesheets and results', 'Fees', 'Announcements'],
    ],
  ])('lists what role %i receives', async (roleCode, names) => {
    notificationsApi.settings.mockResolvedValue(stored);
    renderWith(<SettingsScreen roleCode={roleCode} />);
    const switches = await screen.findAllByRole('switch');
    expect(switches.map((one) => one.getAttribute('aria-label'))).toEqual(names);
  });

  it('switches at once, one change at a time', async () => {
    notificationsApi.settings.mockResolvedValue(stored);
    let answer: (settings: object) => void = () => {};
    notificationsApi.setPush.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWith(<SettingsScreen roleCode={TEACHER} />);
    await screen.findAllByRole('switch');
    expect(toggle('Exam datesheets and results')).not.toBeChecked();
    // One the server does not name is on.
    expect(toggle('Announcements')).toBeChecked();
    expect(toggle('Events and holidays')).toHaveAccessibleDescription('New or changed events and holidays');

    await userEvent.click(toggle('Events and holidays'));
    expect(toggle('Events and holidays')).not.toBeChecked();
    expect(toggle('Announcements')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(toggle('Announcements'));
    expect(notificationsApi.setPush).toHaveBeenCalledTimes(1);
    expect(notificationsApi.setPush).toHaveBeenCalledWith({ category: 3, pushEnabled: false });

    act(() => answer([{ category: 3, pushEnabled: false }]));
    await waitFor(() => expect(toggle('Announcements')).not.toHaveAttribute('aria-disabled'));
    expect(toggle('Events and holidays')).not.toBeChecked();
  });

  it('shows what the server answers a change with', async () => {
    notificationsApi.settings.mockResolvedValue(stored);
    // Switched on the phone meanwhile.
    notificationsApi.setPush.mockResolvedValue([
      { category: 3, pushEnabled: false },
      { category: 4, pushEnabled: true },
    ]);
    renderWith(<SettingsScreen roleCode={TEACHER} />);
    await screen.findAllByRole('switch');
    await userEvent.click(toggle('Events and holidays'));
    await waitFor(() => expect(toggle('Exam datesheets and results')).toBeChecked());
  });

  it('reads the settings again each time it is opened', async () => {
    notificationsApi.settings.mockResolvedValue(stored);
    const queryClient = newClient();
    const first = renderWith(<SettingsScreen roleCode={TEACHER} />, queryClient);
    await screen.findAllByRole('switch');
    first.unmount();
    renderWith(<SettingsScreen roleCode={TEACHER} />, queryClient);
    await waitFor(() => expect(notificationsApi.settings).toHaveBeenCalledTimes(2));
  });

  it('puts the switch back when the change is refused', async () => {
    notificationsApi.settings.mockResolvedValue(stored);
    notificationsApi.setPush.mockRejectedValue(serverError());
    renderWith(<SettingsScreen roleCode={TEACHER} />);
    await screen.findAllByRole('switch');
    await userEvent.click(toggle('Events and holidays'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(toggle('Events and holidays')).toBeChecked();
  });

  it('offers to try again when the settings cannot be read', async () => {
    notificationsApi.settings.mockRejectedValueOnce(serverError()).mockResolvedValue(stored);
    renderWith(<SettingsScreen roleCode={PARENT} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('switch')).toHaveLength(6);
  });
});
