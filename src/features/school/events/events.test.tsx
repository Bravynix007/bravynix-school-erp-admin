import {
  IconBallFootball,
  IconBeach,
  IconBuildingCarousel,
  IconBus,
  IconCalendarEvent,
  IconConfetti,
  IconFlask,
  IconHeartHandshake,
  IconMasksTheater,
  IconUsersGroup,
  IconWriting,
} from '@tabler/icons-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { todayIst } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { EventScreen } from './event-screen';
import { eventIcon } from './event-text';
import type * as ApiModule from './events-api';
import { createEventsApi } from './events-api';
import { EventsScreen } from './events-screen';
import type { SchoolEvent } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));
vi.mock('./events-api', async (original) => ({
  ...(await original<typeof ApiModule>()),
  eventsApi: api,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/** 2 an Owner, 3 an Institution Admin, 4 a Teacher, 5 a Parent. */
const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { ...signedIn, societyId: 's1' } }, person: { id: 'me' } },
  }),
}));

const event = (overrides: Partial<SchoolEvent> = {}): SchoolEvent => ({
  id: 'ev1',
  title: 'Annual Day',
  description: 'Songs and a play.\nParents are welcome.',
  venue: 'Main ground',
  startDate: '2026-11-17',
  endDate: '2026-11-17',
  durationLabel: 'Evening programme',
  audience: 1,
  scope: 2,
  presetImageCode: 'cultural',
  image: null,
  isHoliday: false,
  holidayType: null,
  holidayForStudents: false,
  holidayForStaff: false,
  holidayPredefinedClassIds: [],
  institutionId: 'i1',
  canEdit: false,
  version: 3,
  ...overrides,
});

const vacation = (overrides: Partial<SchoolEvent> = {}): SchoolEvent =>
  event({
    id: 'ev2',
    title: 'Dasara holidays',
    description: null,
    venue: null,
    startDate: '2026-11-20',
    endDate: '2026-11-22',
    durationLabel: '3 Days Holiday',
    scope: 1,
    institutionId: null,
    presetImageCode: null,
    isHoliday: true,
    holidayType: 2,
    holidayForStudents: true,
    holidayForStaff: true,
    ...overrides,
  });

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/events?month=2026-11');
  signedIn.roleCode = 3;
  api.list.mockImplementation(async (_from: string, _to: string, holidays: boolean) =>
    holidays ? [vacation()] : [event(), vacation()],
  );
  api.get.mockResolvedValue(event());
});

function show(Screen: () => React.ReactNode = EventsScreen) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  const page = () => (
    <QueryClientProvider client={client}>
      <WordsProvider>
        <Screen />
      </WordsProvider>
    </QueryClientProvider>
  );
  const view = render(page());
  return {
    client,
    reread: () => act(() => client.invalidateQueries()),
    /** Another event's page, with what was read before still held. */
    open: (id: string) => {
      window.history.replaceState(null, '', `/school/events/view?id=${id}`);
      view.rerender(page());
    },
  };
}

const showOne = (id = 'ev1') => {
  window.history.replaceState(null, '', `/school/events/view?id=${id}`);
  return show(EventScreen);
};

const listed = () => screen.findByRole('link', { name: 'Annual Day' });
const press = (name: Parameters<typeof inEnglish>[0]) =>
  userEvent.click(screen.getByRole('button', { name: inEnglish(name) }));
/** What a label says beside it, or null while the row is not shown. */
const fact = (label: Parameters<typeof inEnglish>[0]) =>
  screen.queryByText(inEnglish(label), { selector: 'dt' })?.nextElementSibling?.textContent ?? null;

describe('the events of a month', () => {
  it('lists those with a day in the month, each leading to itself', async () => {
    show();

    expect(await listed()).toHaveAttribute('href', '/school/events/view?id=ev1');
    expect(api.list).toHaveBeenCalledExactlyOnceWith('2026-11-01', '2026-11-30', false);
    expect(screen.getByRole('heading', { level: 2, name: 'November 2026' })).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Evening programme · Main ground');
    expect(within(rows[0]!).queryByText(inEnglish('eventHolidayTag'))).not.toBeInTheDocument();
    // Without a place, nothing is left hanging after what the creator wrote.
    expect(within(rows[1]!).getByText('3 Days Holiday')).toHaveTextContent(/^3 Days Holiday$/);
    expect(within(rows[1]!).getByText(inEnglish('eventHolidayTag'))).toBeInTheDocument();
  });

  it('opens on this month, and on a month of the address only if it is one', async () => {
    window.history.replaceState(null, '', '/school/events?month=2026-13&show=nothing');
    show();
    await listed();

    expect(api.list.mock.lastCall![0]).toBe(`${todayIst().slice(0, 7)}-01`);
    expect(screen.getByRole('tab', { name: inEnglish('eventsFilterAll') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('moves a month at a time, over the end of a year too, and keeps it in the address', async () => {
    window.history.replaceState(null, '', '/school/events?month=2026-12');
    show();
    await listed();

    await press('eventsNextMonth');
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('2027-01-01', '2027-01-31', false));
    expect(window.location.search).toBe('?month=2027-01');

    await press('eventsPreviousMonth');
    await press('eventsPreviousMonth');
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30', false));
  });

  it('lists only the holidays when asked, and keeps that in the address', async () => {
    show();
    await listed();

    await userEvent.click(screen.getByRole('tab', { name: inEnglish('eventsFilterHolidays') }));

    expect(await screen.findByRole('link', { name: 'Dasara holidays' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Annual Day' })).not.toBeInTheDocument());
    expect(api.list).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30', true);
    expect(window.location.search).toBe('?month=2026-11&show=holidays');
  });

  it.each([
    ['', 'eventsEmptyTitle'],
    ['&show=holidays', 'eventsEmptyHolidaysTitle'],
  ] as const)('says when a month has none%s', async (filter, title) => {
    window.history.replaceState(null, '', `/school/events?month=2026-11${filter}`);
    api.list.mockResolvedValue([]);
    show();

    expect(await screen.findByText(inEnglish(title))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('eventsEmptyMessage'))).toBeInTheDocument();
  });

  it('offers another try after a failed read', async () => {
    api.list.mockRejectedValueOnce(ApiError.network(null));
    show();
    await screen.findByText(inEnglish('errorNetwork'));

    await press('retry');

    expect(await listed()).toBeInTheDocument();
    // Try again went with the failure; the keyboard did not go to the top of the page.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('keeps the month and says so when it cannot be read again', async () => {
    const view = show();
    await listed();

    api.list.mockRejectedValue(ApiError.network(null));
    await view.reread();

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Annual Day' })).toBeInTheDocument();
  });

  it.each([2, 4])('is a page of every member of staff (role %i)', async (roleCode) => {
    signedIn.roleCode = roleCode;
    show();

    expect(await listed()).toBeInTheDocument();
  });

  it('is not a parent’s page', () => {
    signedIn.roleCode = 5;
    show();

    expect(screen.getByText("You don't have access to this.")).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('one event', () => {
  it('shows what it is, when and where, and leads back to its own month', async () => {
    showOne();

    expect(await screen.findByRole('heading', { level: 1, name: 'Annual Day' })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledExactlyOnceWith('ev1');
    expect(screen.getByRole('link', { name: inEnglish('eventsTitle') })).toHaveAttribute(
      'href',
      '/school/events?month=2026-11',
    );
    expect(screen.getByText('Evening programme')).toBeInTheDocument();
    expect(screen.getByText(/Songs and a play/)).toBeInTheDocument();
    expect(fact('eventWhen')).toBe('17-11-2026');
    expect(fact('eventVenue')).toBe('Main ground');
    expect(fact('eventAudience')).toBe(inEnglish('eventAudienceEveryone'));
    expect(fact('eventScope')).toBe(inEnglish('eventScopeInstitution'));
    expect(fact('eventHolidayType')).toBeNull();
    expect(fact('eventHolidayFor')).toBeNull();
    expect(fact('eventHolidayClasses')).toBeNull();
    expect(screen.queryByText(inEnglish('eventHolidayTag'))).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('says of a holiday its kind, whom it is for and which classes', async () => {
    api.get.mockResolvedValue(vacation());
    showOne('ev2');

    expect(await screen.findByText(inEnglish('eventHolidayTag'))).toBeInTheDocument();
    expect(fact('eventWhen')).toBe(inEnglish('eventDays', { start: '20-11-2026', end: '22-11-2026' }));
    expect(fact('eventVenue')).toBeNull();
    expect(fact('eventScope')).toBe(inEnglish('eventScopeSociety'));
    expect(fact('eventHolidayType')).toBe(inEnglish('eventHolidayVacation'));
    expect(fact('eventHolidayFor')).toBe(inEnglish('eventHolidayForBoth'));
    expect(fact('eventHolidayClasses')).toBe(inEnglish('eventHolidayEveryClass'));
  });

  it.each([
    [2, 'eventAudienceStudents'],
    [3, 'eventAudienceStaff'],
  ] as const)('says whom audience %i is', async (audience, words) => {
    api.get.mockResolvedValue(event({ audience }));
    showOne();
    await screen.findByRole('heading', { level: 1, name: 'Annual Day' });

    expect(fact('eventAudience')).toBe(inEnglish(words));
  });

  it.each([
    [1, 'eventHolidayPublic'],
    [3, 'eventHolidayEvent'],
    [4, 'eventHolidayOptional'],
  ] as const)('says what kind holiday %i is', async (holidayType, words) => {
    api.get.mockResolvedValue(vacation({ holidayType }));
    showOne('ev2');
    await screen.findByRole('heading', { level: 1, name: 'Dasara holidays' });

    expect(fact('eventHolidayType')).toBe(inEnglish(words));
  });

  it('keeps the lines of what the creator wrote', async () => {
    showOne();

    const written = await screen.findByText(/Songs and a play/);

    expect(written.textContent).toBe('Songs and a play.\nParents are welcome.');
    expect(written).toHaveClass('whitespace-pre-line');
  });

  it('offers another try after a failed read, and keeps the keyboard', async () => {
    api.get.mockRejectedValueOnce(ApiError.network(null));
    showOne();
    await screen.findByText(inEnglish('errorNetwork'));

    await press('retry');

    expect(await screen.findByRole('heading', { level: 1, name: 'Annual Day' })).toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('reads each event for itself, never showing one for another', async () => {
    const view = showOne('ev1');
    await screen.findByRole('heading', { level: 1, name: 'Annual Day' });

    api.get.mockResolvedValue(vacation());
    view.open('ev2');

    expect(await screen.findByRole('heading', { level: 1, name: 'Dasara holidays' })).toBeInTheDocument();
    expect(api.get).toHaveBeenLastCalledWith('ev2');
  });

  it.each([
    [{ holidayForStaff: false, holidayPredefinedClassIds: ['p1', 'p2'] }, 'eventHolidayForStudents', 2],
    [{ holidayForStudents: false }, 'eventHolidayForStaff', null],
  ] as const)('names the classes only of a holiday for students (%o)', async (change, whom, classes) => {
    api.get.mockResolvedValue(vacation({ ...change, holidayPredefinedClassIds: ['p1', 'p2'] }));
    showOne('ev2');
    await screen.findByRole('heading', { level: 1, name: 'Dasara holidays' });

    expect(fact('eventHolidayFor')).toBe(inEnglish(whom));
    expect(fact('eventHolidayClasses')).toBe(
      classes === null ? null : inEnglish('eventHolidaySomeClasses', { count: classes }),
    );
  });

  it('shows the picture of an event that has one of its own', async () => {
    api.get.mockResolvedValue(
      event({ presetImageCode: null, image: { id: 'f1', url: 'https://store.test/annual.jpg' } }),
    );
    showOne();

    expect(await screen.findByRole('img', { name: inEnglish('eventPictureLabel') })).toHaveAttribute(
      'src',
      'https://store.test/annual.jpg',
    );
  });

  it('draws an event whose picture does not load as one that has none', async () => {
    api.get.mockResolvedValue(
      event({ presetImageCode: null, image: { id: 'f1', url: 'https://store.test/gone.jpg' } }),
    );
    showOne();

    fireEvent.error(await screen.findByRole('img', { name: inEnglish('eventPictureLabel') }));

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Evening programme')).toBeInTheDocument();
  });

  it.each([
    ['no id', '/school/events/view', null],
    ['one that is not theirs to read', '/school/events/view?id=ev9', refused(404, 'NOT_FOUND')],
  ])('says so for %s, with the way back', async (_, address, error) => {
    window.history.replaceState(null, '', address);
    api.get.mockRejectedValue(error);
    show(EventScreen);

    expect(await screen.findByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: inEnglish('eventsTitle') })).toHaveAttribute(
      'href',
      '/school/events',
    );
    expect(api.get).toHaveBeenCalledTimes(error ? 1 : 0);
  });

  it('takes down one that was removed, and keeps one that cannot be read again', async () => {
    const view = showOne();
    await screen.findByRole('heading', { level: 1, name: 'Annual Day' });

    api.get.mockRejectedValue(ApiError.network(null));
    await view.reread();
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText('Evening programme')).toBeInTheDocument();

    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await view.reread();
    expect(await screen.findByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
    expect(screen.queryByText('Evening programme')).not.toBeInTheDocument();
  });

  it('is not a parent’s page', () => {
    signedIn.roleCode = 5;
    showOne();

    expect(screen.getByText("You don't have access to this.")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('the picture of an event with none of its own', () => {
  it.each([
    ['assembly', IconUsersGroup],
    ['celebration', IconConfetti],
    ['cultural', IconMasksTheater],
    ['exam', IconWriting],
    ['festival', IconBuildingCarousel],
    ['holiday', IconBeach],
    ['meeting', IconHeartHandshake],
    ['science', IconFlask],
    ['sports', IconBallFootball],
    ['trip', IconBus],
  ])('is the preset %s it was given', (presetImageCode, icon) => {
    expect(eventIcon({ presetImageCode, isHoliday: true })).toBe(icon);
  });

  it('is a beach for a holiday without one, else a calendar', () => {
    expect(eventIcon({ presetImageCode: null, isHoliday: true })).toBe(IconBeach);
    expect(eventIcon({ presetImageCode: null, isHoliday: false })).toBe(IconCalendarEvent);
    expect(eventIcon({ presetImageCode: 'unheard-of', isHoliday: false })).toBe(IconCalendarEvent);
  });
});

describe('the events endpoints', () => {
  it('asks for the holidays alone only when told to', async () => {
    const data = vi.fn().mockResolvedValue([]);
    const events = createEventsApi({ data } as unknown as ApiClient);

    await events.list('2026-11-01', '2026-11-30', false);
    await events.list('2026-11-01', '2026-11-30', true);
    await events.get('ev 1');

    expect(data.mock.calls).toEqual([
      ['events', { query: { from: '2026-11-01', to: '2026-11-30', holidays: undefined } }],
      ['events', { query: { from: '2026-11-01', to: '2026-11-30', holidays: true } }],
      ['events/ev%201'],
    ]);
  });
});
