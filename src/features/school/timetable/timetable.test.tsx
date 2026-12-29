import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { SectionTimetableScreen } from './section-timetable-screen';
import { createTimetableApi } from './timetable-api';
import { TimetableScreen } from './timetable-screen';
import type { TimetableEntry } from './types';

const api = vi.hoisted(() => ({
  sectionWeek: vi.fn(),
  ownWeek: vi.fn(),
  add: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('./timetable-api', async (original) => ({ ...(await original<object>()), timetableApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));
const slots = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../time-slots/time-slots-api', () => ({ timeSlotsApi: slots }));
const subjects = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../subjects/subjects-api', () => ({ subjectsApi: subjects }));
const staff = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../staff/staff-api', () => ({ staffApi: staff }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/** 2 an Owner, 3 an Institution Admin, 4 a Teacher, 5 a Parent. */
const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { ...signedIn, societyId: 's1' } } } }),
}));

const period = (number: number, start: string, end: string, more = {}) => ({
  id: `p${number}`,
  periodNo: number,
  label: null,
  startTime: start,
  endTime: end,
  isBreak: false,
  ...more,
});
const first = period(1, '09:00', '09:45');
const lunch = period(2, '12:30', '13:15', { label: 'Lunch', isBreak: true });

const lesson = (overrides: Partial<TimetableEntry> = {}): TimetableEntry => ({
  id: 'e1',
  sectionId: 's5a',
  sectionName: 'A',
  className: 'Class 5',
  dayOfWeek: 1,
  timeSlot: first,
  isBreak: false,
  subject: { id: 'sub1', name: 'Mathematics' },
  teacher: { id: 'staff1', displayName: 'Meera Nair' },
  version: 2,
  ...overrides,
});
const pause = lesson({ id: 'e2', timeSlot: lunch, isBreak: true, subject: null, teacher: null });

const refused = (status: number, code: string, details: Record<string, unknown> = {}) =>
  new ApiError(status, code, 'refused', 'req-1', [], details);

const member = (id: string, firstName: string, isBlocked = false) => ({
  id,
  firstName,
  lastName: null,
  isBlocked,
});

/** What the server holds of the week, which a test changes as a write would. */
let held: TimetableEntry[];

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  held = [lesson(), pause];
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
  sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);
  slots.list.mockResolvedValue([first, lunch]);
  subjects.list.mockResolvedValue([{ id: 'sub1', name: 'Mathematics' }]);
  staff.list.mockImplementation(async ({ page }: { page: number }) => ({
    items:
      page === 1
        ? [member('staff1', 'Meera'), member('staff3', 'Blocked', true)]
        : [member('staff2', 'Suresh')],
    meta: { page, limit: 100, totalItems: 101, totalPages: 2 },
  }));
  api.sectionWeek.mockImplementation(async () => held);
  api.ownWeek.mockImplementation(async () => held);
});

/** The cache as the app has it: an answer counts as fresh for half a minute. */
const appCache = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });

function show(Screen: () => React.ReactNode, client = appCache()) {
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <Screen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { client, unmount, reread: () => act(() => client.invalidateQueries()) };
}

const arranged = (at = 'institution=i1&class=c5&section=s5a', client?: QueryClient) => {
  window.history.replaceState(null, '', `/school/classes/timetable?${at}`);
  return show(SectionTimetableScreen, client);
};

const keptFocus = () => waitFor(() => expect(document.activeElement).not.toBe(document.body));

type Word = Parameters<typeof inEnglish>[0];
const day = (name: string) => within(screen.getByRole('region', { name }));
const loaded = () => screen.findByRole('region', { name: 'Monday' });
const dialog = () => within(screen.getByRole('dialog'));
const field = (name: Word) => dialog().getByLabelText(new RegExp(`^${inEnglish(name)}`));
const save = () => userEvent.click(dialog().getByRole('button', { name: inEnglish('timetableEntrySave') }));
const action = (word: Word) =>
  screen.getByRole('button', {
    name: `${inEnglish(word)}: Monday, ${inEnglish('timeSlotName', { number: 1 })}`,
  });
const openAdd = async () => {
  await loaded();
  await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));
  await dialog().findByRole('option', { name: 'Monday' });
};
const openEdit = async () => {
  await loaded();
  await userEvent.click(action('timetableEntryEdit'));
  await dialog().findByRole('option', { name: 'Monday' });
};
const choose = (name: Word, value: string) => userEvent.selectOptions(field(name), value);

describe('the calls', () => {
  it('reads one view, and sends no subject or teacher for a break', async () => {
    const data = vi.fn().mockResolvedValue([]);
    const calls = createTimetableApi({ data } as unknown as ApiClient);
    await calls.sectionWeek('s5a');
    await calls.ownWeek('i1');
    const input = {
      dayOfWeek: 2,
      timeSlotId: 'p2',
      isBreak: true,
      subjectId: 'sub1',
      staffMemberId: 'staff1',
    };
    await calls.add('s5a', input);
    await calls.change(lesson(), { ...input, isBreak: false });
    await calls.remove('e1');

    expect(data.mock.calls).toEqual([
      ['timetable/entries', { query: { sectionId: 's5a' } }],
      ['timetable/entries', { query: { staffMemberId: 'me', institutionId: 'i1' } }],
      [
        'timetable/entries',
        { method: 'POST', body: { sectionId: 's5a', dayOfWeek: 2, timeSlotId: 'p2', isBreak: true } },
      ],
      ['timetable/entries/e1', { method: 'PATCH', body: { version: 2, ...input, isBreak: false } }],
      ['timetable/entries/e1', { method: 'DELETE' }],
    ]);
  });
});

describe("a teacher's week", () => {
  beforeEach(() => {
    signedIn.roleCode = 4;
  });

  it('shows each day with its periods and the section of each lesson, read only', async () => {
    show(TimetableScreen);
    await loaded();

    expect(api.ownWeek).toHaveBeenCalledExactlyOnceWith('i1');
    expect(
      screen.getAllByRole('region').map((region) => region.getAttribute('aria-labelledby')),
    ).toHaveLength(6);
    const monday = day('Monday');
    expect(monday.getByText(inEnglish('timetableDayCount', { count: 1 }))).toBeInTheDocument();
    expect(monday.getByRole('heading', { level: 3, name: 'Mathematics' })).toBeInTheDocument();
    expect(monday.getByRole('heading', { level: 3, name: 'Lunch' })).toBeInTheDocument();
    expect(monday.getByText(inEnglish('timetableBreak'))).toBeInTheDocument();
    expect(monday.getByText('Period 1 · 09:00 to 09:45')).toBeInTheDocument();
    expect(monday.getAllByText('Class 5 - A')).toHaveLength(2);
    expect(screen.queryByText('Meera Nair')).not.toBeInTheDocument();
    expect(day('Tuesday').getByText(inEnglish('timetableDayEmpty'))).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    ['2026-12-28T03:45:00Z', 'Monday'],
    ['2026-12-27T03:45:00Z', undefined],
  ])('marks today in India (%s)', async (now, today) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    try {
      show(TimetableScreen);
      await loaded();

      const marked = screen
        .getAllByRole('region')
        .filter((region) => region.getAttribute('aria-current') === 'date');
      expect(marked.map((region) => within(region).getByRole('heading', { level: 2 }).textContent)).toEqual(
        today ? [today] : [],
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('says when there is no lesson yet, with nothing to add', async () => {
    held = [];
    show(TimetableScreen);

    expect(await screen.findByText(inEnglish('timetableEmptyTitle'))).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'errorTimetableNotAssigned'],
    [422, 'CURRENT_YEAR_REQUIRED', 'errorTimetableNoYear'],
    [404, 'NOT_FOUND', 'errorTimetableNotFound'],
  ] as const)('shows nothing read before once refused (%i %s)', async (status, code, words) => {
    const view = show(TimetableScreen);
    await loaded();

    api.ownWeek.mockRejectedValue(refused(status, code));
    await view.reread();

    expect(await screen.findByText(inEnglish(words))).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('keeps what was read when it cannot be read again', async () => {
    const view = show(TimetableScreen);
    await loaded();

    api.ownWeek.mockRejectedValue(ApiError.network(null));
    await view.reread();

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(day('Monday').getByRole('heading', { name: 'Mathematics' })).toBeInTheDocument();
  });

  it('is read again each time it is opened', async () => {
    const view = show(TimetableScreen);
    await loaded();
    view.unmount();

    held = [lesson({ subject: { id: 'sub1', name: 'Maths, renamed' } })];
    show(TimetableScreen, view.client);

    expect(await screen.findByRole('heading', { name: 'Maths, renamed' })).toBeInTheDocument();
  });

  it('shows each Institution its own week', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    show(TimetableScreen);
    await loaded();

    api.ownWeek.mockReturnValue(new Promise(() => {}));
    await userEvent.selectOptions(screen.getByLabelText(inEnglish('institutionTitle')), 'i2');

    await waitFor(() => expect(api.ownWeek).toHaveBeenLastCalledWith('i2'));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('reads the Institutions again when the week says one is gone', async () => {
    api.ownWeek.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show(TimetableScreen);

    await waitFor(() => expect(institutions.list.mock.calls.length).toBeGreaterThan(1));
  });

  it('keeps the keyboard on the page through Try again', async () => {
    api.ownWeek.mockRejectedValue(ApiError.network(null));
    show(TimetableScreen);
    await screen.findByText(inEnglish('errorNetwork'));

    await userEvent.click(screen.getByRole('button', { name: inEnglish('retry') }));
    await waitFor(() => expect(api.ownWeek).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: inEnglish('retry') });
    await keptFocus();

    api.ownWeek.mockImplementation(async () => held);
    await userEvent.click(screen.getByRole('button', { name: inEnglish('retry') }));
    await loaded();
    await keptFocus();
  });

  it('is not a page of an Admin', () => {
    signedIn.roleCode = 3;
    show(TimetableScreen);

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.ownWeek).not.toHaveBeenCalled();
  });
});

describe("a section's week", () => {
  it('names the section, the teacher of each lesson and the way back', async () => {
    arranged();
    await loaded();

    expect(screen.getByText('Class 5 - A')).toBeInTheDocument();
    expect(day('Monday').getByText('Meera Nair')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: inEnglish('sectionsTitle') })).toHaveAttribute(
      'href',
      '/school/classes/sections?institution=i1&class=c5',
    );
    expect(api.sectionWeek).toHaveBeenCalledExactlyOnceWith('s5a');
  });

  it('offers to add the first entry of an empty week', async () => {
    held = [];
    arranged();

    expect(await screen.findByText(inEnglish('timetableEmptyTitle'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') })).toBeInTheDocument();
  });

  it('is read again each time it is opened', async () => {
    const view = arranged();
    await loaded();
    view.unmount();

    held = [lesson({ teacher: { id: 'staff2', displayName: 'Suresh' } })];
    arranged(undefined, view.client);

    expect(await screen.findByText('Suresh')).toBeInTheDocument();
  });

  it('shows each section its own week', async () => {
    sections.list.mockResolvedValue([
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ]);
    const view = arranged();
    await loaded();
    view.unmount();

    api.sectionWeek.mockReturnValue(new Promise(() => {}));
    arranged('institution=i1&class=c5&section=s5b', view.client);

    expect(await screen.findByText('Class 5 - B')).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('looks for the section again when its week is not found', async () => {
    api.sectionWeek.mockRejectedValue(refused(404, 'NOT_FOUND'));
    arranged();

    await waitFor(() => expect(classes.list.mock.calls.length).toBeGreaterThan(1));
  });

  it('says so when the class is no longer there to read', async () => {
    classes.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    arranged();

    expect(await screen.findByText(inEnglish('errorTimetableNotFound'))).toBeInTheDocument();
  });

  it('keeps the week when the classes cannot be read again', async () => {
    const view = arranged();
    await loaded();

    classes.list.mockRejectedValue(ApiError.network(null));
    sections.list.mockRejectedValue(ApiError.network(null));
    await view.reread();

    expect(day('Monday').getByRole('heading', { name: 'Mathematics' })).toBeInTheDocument();
  });

  it('says a closed section is gone, though the classes cannot be read again', async () => {
    const view = arranged();
    await loaded();

    classes.list.mockRejectedValue(ApiError.network(null));
    sections.list.mockResolvedValue([]);
    await view.reread();

    expect(await screen.findByText(inEnglish('errorTimetableNotFound'))).toBeInTheDocument();
  });

  it.each([
    ['the week', () => api.sectionWeek],
    ['the classes', () => classes.list],
  ])('keeps the keyboard on the page through Try again for %s', async (_, read) => {
    read().mockRejectedValueOnce(ApiError.network(null));
    arranged();
    await screen.findByText(inEnglish('errorNetwork'));

    await userEvent.click(screen.getByRole('button', { name: inEnglish('retry') }));

    await loaded();
    await keptFocus();
  });

  it('says so for a section its class does not have', async () => {
    sections.list.mockResolvedValue([]);
    arranged();

    expect(await screen.findByText(inEnglish('errorTimetableNotFound'))).toBeInTheDocument();
    expect(api.sectionWeek).not.toHaveBeenCalled();
  });

  it('says so for an address that names no section', () => {
    window.history.replaceState(null, '', '/school/classes/timetable?institution=i1&class=c5');
    show(SectionTimetableScreen);

    expect(screen.getByText(inEnglish('errorTimetableNotFound'))).toBeInTheDocument();
  });

  it('is not a page of a teacher', () => {
    signedIn.roleCode = 4;
    arranged();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
  });
});

describe('adding an entry', () => {
  it('offers every teacher who is not blocked, sends the lesson once and reads the week again', async () => {
    held = [];
    api.add.mockImplementation(async () => {
      held = [lesson()];
      return held[0];
    });
    const view = arranged();
    view.client.setQueryData(['school', 'home', 'i1'], {});
    await screen.findByText(inEnglish('timetableEmptyTitle'));
    await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));
    await dialog().findByRole('option', { name: 'Suresh' });
    // The lists arrive after the dialog has opened, and the first field takes the keyboard from Cancel.
    expect(field('timetableEntryDay')).toHaveFocus();
    expect(staff.list).toHaveBeenCalledWith(expect.objectContaining({ institutionId: 'i1' }));
    expect(dialog().getByRole('option', { name: 'Meera' })).toBeInTheDocument();
    expect(dialog().queryByRole('option', { name: 'Blocked' })).not.toBeInTheDocument();
    expect(dialog().getByRole('option', { name: 'Lunch · 12:30 to 13:15' })).toBeInTheDocument();

    await choose('timetableEntryDay', '1');
    await choose('timetableEntryPeriod', 'p1');
    await choose('timetableEntrySubject', 'sub1');
    await choose('timetableEntryTeacher', 'staff2');
    await save();

    expect(await screen.findByText(inEnglish('timetableEntrySaved'))).toBeInTheDocument();
    expect(api.add).toHaveBeenCalledExactlyOnceWith('s5a', {
      dayOfWeek: 1,
      timeSlotId: 'p1',
      isBreak: false,
      subjectId: 'sub1',
      staffMemberId: 'staff2',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await loaded()).toBeInTheDocument();
    expect(view.client.getQueryState(['school', 'home', 'i1'])!.isInvalidated).toBe(true);
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('makes a break of a break period, which asks for no subject or teacher', async () => {
    api.add.mockResolvedValue(pause);
    arranged();
    await openAdd();

    await choose('timetableEntryDay', '2');
    await choose('timetableEntryPeriod', 'p2');

    const box = field('timetableEntryBreak');
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    expect(dialog().queryByLabelText(new RegExp(`^${inEnglish('timetableEntrySubject')}`))).toBeNull();
    await save();

    await waitFor(() => expect(api.add).toHaveBeenCalledOnce());
    expect(api.add.mock.calls[0]![1]).toMatchObject({ dayOfWeek: 2, timeSlotId: 'p2', isBreak: true });
  });

  it('lets a teaching period be a break too', async () => {
    api.add.mockResolvedValue(pause);
    arranged();
    await openAdd();

    await choose('timetableEntryDay', '2');
    await choose('timetableEntryPeriod', 'p1');
    await userEvent.click(field('timetableEntryBreak'));
    await save();

    await waitFor(() => expect(api.add).toHaveBeenCalledOnce());
    expect(api.add.mock.calls[0]![1]).toMatchObject({ timeSlotId: 'p1', isBreak: true });
  });

  it('asks for what is missing before sending', async () => {
    arranged();
    await openAdd();

    await save();

    expect(dialog().getAllByText(inEnglish('errorFieldRequired'))).toHaveLength(4);
    expect(api.add).not.toHaveBeenCalled();
  });

  it('says to add the periods first when there are none', async () => {
    slots.list.mockResolvedValue([]);
    arranged();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));

    expect(await dialog().findByText(inEnglish('timetableEntryNoPeriodsTitle'))).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: inEnglish('timetableEntrySave') })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('reads every list that failed again, with the keyboard kept in the form', async () => {
    subjects.list.mockRejectedValue(ApiError.network(null));
    slots.list.mockRejectedValue(ApiError.network(null));
    arranged();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));
    await dialog().findByText(inEnglish('errorNetwork'));
    const inForm = () =>
      waitFor(() =>
        expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement),
      );

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('retry') }));
    await waitFor(() => expect(slots.list).toHaveBeenCalledTimes(2));
    await inForm();

    subjects.list.mockResolvedValue([{ id: 'sub1', name: 'Mathematics' }]);
    slots.list.mockResolvedValue([first, lunch]);
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('retry') }));

    expect(await dialog().findByRole('option', { name: 'Mathematics' })).toBeInTheDocument();
    expect(dialog().getByRole('option', { name: 'Lunch · 12:30 to 13:15' })).toBeInTheDocument();
    await inForm();
  });

  it('keeps the keyboard in the form when Try again finds no period', async () => {
    slots.list.mockRejectedValueOnce(ApiError.network(null));
    slots.list.mockResolvedValue([]);
    arranged();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));
    await dialog().findByText(inEnglish('errorNetwork'));

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('retry') }));

    await dialog().findByText(inEnglish('timetableEntryNoPeriodsTitle'));
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement),
    );
  });

  it('offers the teachers of the Institution of the week, and none of another meanwhile', async () => {
    const view = arranged();
    await openAdd();
    view.unmount();

    staff.list.mockReturnValue(new Promise(() => {}));
    arranged('institution=i2&class=c5&section=s5a', view.client);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: inEnglish('timetableEntryAdd') }));

    await waitFor(() =>
      expect(staff.list).toHaveBeenLastCalledWith(expect.objectContaining({ institutionId: 'i2' })),
    );
    expect(dialog().queryByRole('option', { name: 'Meera' })).not.toBeInTheDocument();
  });

  const fill = async () => {
    await choose('timetableEntryDay', '1');
    await choose('timetableEntryPeriod', 'p1');
    await choose('timetableEntrySubject', 'sub1');
    await choose('timetableEntryTeacher', 'staff1');
  };

  it.each([
    [409, 'SECTION_SLOT_TAKEN', {}, inEnglish('errorTimetableSlotTaken')],
    [409, 'TEACHER_DOUBLE_BOOKED', {}, inEnglish('errorTimetableTeacherBusy')],
    [
      409,
      'TEACHER_DOUBLE_BOOKED',
      { conflict: { sectionName: 'B', className: 'Class 6' } },
      inEnglish('errorTimetableTeacherBusyIn', { section: 'Class 6 - B' }),
    ],
    [400, 'INVALID_SLOT', {}, inEnglish('errorTimetableInvalidSlot')],
    [422, 'SUBJECT_NOT_TAUGHT', {}, inEnglish('errorTimetableSubjectNotTaught')],
    [422, 'STAFF_NOT_AT_INSTITUTION', {}, inEnglish('errorTimetableTeacherElsewhere')],
    [422, 'STAFF_BLOCKED', {}, inEnglish('errorTimetableTeacherBlocked')],
    [403, 'NOT_ASSIGNED', {}, inEnglish('errorTimetableNotAssigned')],
  ])('says why it was refused (%i %s %j)', async (status, code, details, sentence) => {
    api.add.mockRejectedValue(refused(status, code, details));
    arranged();
    await openAdd();

    await fill();
    await save();

    expect(await dialog().findByText(sentence)).toBeInTheDocument();
    expect(dialog().queryByRole('button', { name: inEnglish('backToList') })).not.toBeInTheDocument();
  });

  it('says under its field that a subject was taken out of use', async () => {
    api.add.mockRejectedValue(
      new ApiError(422, 'REFERENCE_INACTIVE', 'refused', 'req-1', [
        { field: 'subjectId', code: 'REFERENCE_INACTIVE', message: 'refused' },
      ]),
    );
    arranged();
    await openAdd();

    await fill();
    await save();

    expect(await dialog().findByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    // Said once, under the field, and not again above the buttons.
    expect(dialog().getAllByRole('alert')).toHaveLength(1);
  });

  it.each([
    ['REFERENCE_INACTIVE', 'subjectId', 'timetableEntrySubject', 'Mathematics'],
    ['STAFF_BLOCKED', undefined, 'timetableEntryTeacher', 'Meera'],
    ['STAFF_NOT_AT_INSTITUTION', undefined, 'timetableEntryTeacher', 'Meera'],
    ['INVALID_SLOT', undefined, 'timetableEntryPeriod', 'Period 1 · 09:00 to 09:45'],
  ] as const)('reads the lists again after %s, and asks for another', async (code, named, name, gone) => {
    api.add.mockRejectedValue(
      new ApiError(422, code, 'refused', 'req-1', named ? [{ field: named, code, message: 'refused' }] : []),
    );
    arranged();
    await openAdd();
    await fill();
    subjects.list.mockResolvedValue([{ id: 'sub2', name: 'Science' }]);
    slots.list.mockResolvedValue([lunch, period(3, '14:00', '14:45')]);
    staff.list.mockResolvedValue({
      items: [member('staff2', 'Suresh')],
      meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
    });

    await save();

    await waitFor(() => expect(dialog().queryByRole('option', { name: gone })).not.toBeInTheDocument());
    expect(field(name)).toHaveValue('');
  });

  it.each([
    ['dayOfWeek', 'timetableEntryDay'],
    ['timeSlotId', 'timetableEntryPeriod'],
    ['staffMemberId', 'timetableEntryTeacher'],
  ] as const)('shows what the server says of %s at its field', async (named, name) => {
    api.add.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-1', [
        { field: named, code: 'INVALID_VALUE', message: 'Not this one.' },
      ]),
    );
    arranged();
    await openAdd();

    await fill();
    await save();

    await waitFor(() => expect(field(name)).toHaveAccessibleDescription(/Not this one\./));
    expect(dialog().getAllByRole('alert')).toHaveLength(1);
  });

  it('gives way to the page when the section was closed', async () => {
    api.add.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    arranged();
    await openAdd();
    await fill();
    // The week of a closed section is still answered: only its class says it has gone.
    sections.list.mockResolvedValue([]);

    await save();

    expect(await screen.findByText(inEnglish('errorTimetableNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await keptFocus();
  });
});

describe('changing an entry', () => {
  it('sends the entry as it was read, with what was changed', async () => {
    api.change.mockResolvedValue(lesson());
    arranged();
    await openEdit();
    expect(field('timetableEntryDay')).toHaveValue('1');
    expect(field('timetableEntryPeriod')).toHaveValue('p1');
    expect(field('timetableEntrySubject')).toHaveValue('sub1');

    await choose('timetableEntryDay', '3');
    await save();

    expect(await screen.findByText(inEnglish('timetableEntrySaved'))).toBeInTheDocument();
    expect(api.change).toHaveBeenCalledExactlyOnceWith(lesson(), {
      dayOfWeek: 3,
      timeSlotId: 'p1',
      isBreak: false,
      subjectId: 'sub1',
      staffMemberId: 'staff1',
    });
  });

  it('asks again for a teacher who can no longer be given a lesson', async () => {
    held = [lesson({ teacher: { id: 'staff3', displayName: 'Blocked' } })];
    arranged();
    await openEdit();

    await save();

    expect(dialog().getByText(inEnglish('errorFieldRequired'))).toBeInTheDocument();
    expect(api.change).not.toHaveBeenCalled();
  });

  it.each([
    ['period', 'timetableEntryPeriod', () => ({ timeSlot: { ...first, id: 'gone' } })],
    ['subject', 'timetableEntrySubject', () => ({ subject: { id: 'gone', name: 'Latin' } })],
  ] as const)('asks again for a %s that is no longer offered', async (_, name, change) => {
    held = [lesson(change())];
    arranged();
    await openEdit();
    expect(field(name)).toHaveValue('');

    await save();

    expect(dialog().getByText(inEnglish('errorFieldRequired'))).toBeInTheDocument();
    expect(api.change).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'VERSION_CONFLICT', 'errorVersionConflict'],
    [404, 'NOT_FOUND', 'errorTimetableNotFound'],
  ] as const)('leads back to the week when it is out of date (%i %s)', async (status, code, words) => {
    api.change.mockRejectedValue(refused(status, code));
    arranged();
    await openEdit();

    await save();
    expect(await dialog().findByText(inEnglish(words))).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('backToList') }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('deleting an entry', () => {
  const confirm = () =>
    userEvent.click(dialog().getByRole('button', { name: inEnglish('timetableEntryDelete') }));

  it('asks first, then deletes, says so and keeps the keyboard', async () => {
    api.remove.mockImplementation(async () => {
      held = [pause];
    });
    arranged();
    await loaded();

    await userEvent.click(action('timetableEntryDelete'));
    expect(dialog().getByText(inEnglish('timetableEntryDeleteMessage'))).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    await confirm();

    expect(await screen.findByText(inEnglish('timetableEntryDeleted'))).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('e1');
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Mathematics' })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says why it was refused, keeps the entry and does not carry it to the next', async () => {
    api.remove.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    arranged();
    await loaded();
    await userEvent.click(action('timetableEntryDelete'));

    await confirm();

    expect(await dialog().findByText(inEnglish('errorTimetableNotAssigned'))).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    expect(screen.getByRole('heading', { name: 'Mathematics' })).toBeInTheDocument();

    await userEvent.click(action('timetableEntryDelete'));
    expect(dialog().queryByText(inEnglish('errorTimetableNotAssigned'))).not.toBeInTheDocument();
  });
});
