import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type { LinkedChild, Me, RoleContext } from '@/lib/auth/auth-api';
import { setLanguage } from '@/words/language';
import { WordsProvider } from '@/words/words';
import { createHomeApi } from './home-api';
import { shownPercent } from './fees-card';
import { HomeScreen } from './home-screen';
import { standingsAt } from './timetable-card';
import type { HomeCards, HomeLesson } from './types';

const homeApi = vi.hoisted(() => ({ home: vi.fn(), institutions: vi.fn(), societyBlocks: vi.fn() }));
vi.mock('./home-api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  homeApi,
}));

const owner: RoleContext = {
  roleCode: 2,
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  isBlocked: false,
};
const teacher: RoleContext = { ...owner, roleCode: 4, homeInstitutionId: 'i-home' };

function child(overrides: Partial<LinkedChild> = {}): LinkedChild {
  return {
    studentId: 'c1',
    firstName: 'Diya',
    lastName: 'Reddy',
    institutionName: 'Sri Vidya High School',
    className: '6',
    sectionName: 'A',
    isBlocked: false,
    feesOnly: false,
    ...overrides,
  };
}

const parent = (children: LinkedChild[]): RoleContext => ({
  roleCode: 5,
  societyId: null,
  societyName: null,
  isBlocked: children.every((one) => one.isBlocked),
  children,
});

function me(active: RoleContext): Me {
  return {
    userType: active.roleCode,
    session: { activeContext: active },
    person: {
      email: 'priya@school.test',
      firstName: 'Priya',
      lastName: 'Sharma',
      preferredLanguage: 'en',
    },
    contexts: [active],
  };
}

const school = (id: string, name: string) => ({ id, name, logoUrl: null });

const base: HomeCards = {
  greeting: { firstName: 'Priya', date: '2026-12-28', logoUrl: null },
  banners: [],
  upcomingEvents: [
    {
      id: 'e1',
      title: 'Sankranti holiday',
      venue: null,
      startDate: '2027-01-14',
      durationLabel: 'All day',
      isHoliday: true,
    },
  ],
};

const adminCards: HomeCards = {
  ...base,
  tiles: { totalStudents: 1240, teachersAndStaff: 68, pendingAdmissions: 9 },
  studentTrend: [
    { date: '2026-12-21', students: 1238 },
    { date: '2026-12-28', students: 1240 },
  ],
  admissionsSplit: { newEnquiries: 4, visited: 2, followUpsDue: 1 },
  weekAttendance: {
    days: [
      { date: '2026-12-27', percentage: null },
      { date: '2026-12-28', percentage: 91.5 },
    ],
    weekPercentage: 91.5,
    previousWeekPercentage: 93.6,
  },
  feesSnapshot: { total: '100000.00', collected: '99900.00', pending: '100.00', collectedPercent: 99.9 },
  actionRequired: [
    {
      id: 'q1',
      studentName: 'Kiran Rao',
      className: 'Class 5',
      enquiryStatus: 2,
      followUpDate: '2026-12-27',
    },
  ],
  recentAdmissions: [],
};

const teacherCards: HomeCards = {
  ...base,
  todayTimetable: [
    {
      periodNo: 1,
      label: null,
      startTime: '09:00',
      endTime: '09:45',
      isBreak: false,
      subject: { name: 'Maths' },
      teacher: { displayName: 'Priya Sharma' },
      sectionName: 'A',
      className: '6',
    },
  ],
  diaryDue: 1,
  attendanceCard: {
    section: { name: 'A', className: '6' },
    isHoliday: false,
    holidayTitle: null,
    rosterCount: 40,
    presentCount: 37,
    isSubmitted: true,
  },
  recentDiaryEntries: [
    {
      id: 'd1',
      diaryDate: '2026-12-24',
      subject: { name: 'Maths' },
      description: 'Exercise 5.2',
      teacher: { displayName: 'Priya Sharma' },
      sectionName: 'A',
      className: '6',
    },
  ],
  recentResults: [
    {
      publicationId: 'p1',
      exam: { name: 'Unit test 2' },
      section: { name: 'A', className: '6' },
      totalStudents: 40,
      passedStudents: 36,
      classAveragePercentage: '72.50',
    },
  ],
};

const childCards: HomeCards = {
  ...base,
  todayTimetable: [],
  attendanceCard: {
    todayStatus: 'present',
    holidayTitle: null,
    monthPercentage: 96,
    recentDays: [
      { date: '2026-12-24', status: 'absent' },
      { date: '2026-12-28', status: 'present' },
    ],
  },
  recentMarks: [
    {
      exam: { id: 'x1', name: 'Half-yearly' },
      totalObtained: 45.5,
      totalMax: 50,
      percentage: 91,
      gradeName: 'A1',
      isPassed: true,
    },
  ],
  diaryNotes: [],
};

const answer = (cards: HomeCards, isPartial = false) => ({ cards, isPartial });

function renderHome(who: Me) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <WordsProvider>
        <HomeScreen me={who} />
      </WordsProvider>
    </QueryClientProvider>,
  );
}

const section = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  act(() => setLanguage('en'));
  homeApi.societyBlocks.mockResolvedValue([]);
  homeApi.institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'Primary School')]);
});

describe('the Home of an Owner or an Admin', () => {
  it('shows the figures of the Institution chosen, and of the other one once chosen', async () => {
    homeApi.home.mockResolvedValue(answer(adminCards));
    renderHome(me(owner));

    expect(await screen.findByText('1,240')).toBeInTheDocument();
    expect(homeApi.home).toHaveBeenLastCalledWith({ institutionId: 'i1' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Priya');
    expect(screen.getByText('2 more students than a week ago')).toBeInTheDocument();
    expect(screen.getByText('4 new · 2 visited · 1 due')).toBeInTheDocument();
    expect(within(section('Attendance this week')).getByText('92%')).toBeInTheDocument();
    expect(screen.getByText('Down 2 points from last week')).toBeInTheDocument();
    // Never 100% while something is still owed.
    expect(screen.getByText(/99%/)).toBeInTheDocument();
    expect(screen.getByText('₹99,900.00')).toBeInTheDocument();
    expect(within(section('Action Required')).getByText('Kiran Rao')).toBeInTheDocument();
    expect(within(section('Action Required')).getByText('Follow up 27-12-2026')).toBeInTheDocument();
    expect(within(section('Recent Admissions')).getByText('No enquiries yet.')).toBeInTheDocument();
    expect(within(section('Upcoming Events')).getByText('Sankranti holiday')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Institution'), 'i2');
    await waitFor(() => expect(homeApi.home).toHaveBeenLastCalledWith({ institutionId: 'i2' }));
    expect(window.sessionStorage.getItem('school.institution.s1')).toBe('i2');
  });

  it('starts on the Institution chosen last, and ignores one that is not theirs', async () => {
    homeApi.home.mockResolvedValue(answer(base));
    window.sessionStorage.setItem('school.institution.s1', 'i2');
    const { unmount } = renderHome(me(owner));
    await waitFor(() => expect(homeApi.home).toHaveBeenLastCalledWith({ institutionId: 'i2' }));
    unmount();

    window.sessionStorage.setItem('school.institution.s1', 'someone-else');
    renderHome(me(owner));
    await waitFor(() => expect(homeApi.home).toHaveBeenLastCalledWith({ institutionId: 'i1' }));
  });

  it('says so when the Society has no Institution yet', async () => {
    homeApi.institutions.mockResolvedValue([]);
    renderHome(me(owner));
    expect(await screen.findByText('No Institutions yet')).toBeInTheDocument();
    expect(homeApi.home).not.toHaveBeenCalled();
  });

  it('offers Try again when the Institutions cannot be read', async () => {
    homeApi.institutions.mockRejectedValueOnce(ApiError.network(null));
    homeApi.home.mockResolvedValue(answer(adminCards));
    renderHome(me(owner));
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1,240')).toBeInTheDocument();
  });

  it('says that part of the page is missing and reads it again', async () => {
    homeApi.home.mockResolvedValueOnce(answer({ ...adminCards, tiles: null }, true));
    homeApi.home.mockResolvedValue(answer(adminCards));
    renderHome(me(owner));
    expect(await screen.findByText('Some of this page could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText('1,240')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1,240')).toBeInTheDocument();
    expect(screen.queryByText('Some of this page could not be loaded.')).not.toBeInTheDocument();
  });

  it('uses the words of the app for an Institution that is gone', async () => {
    homeApi.home.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Not found', 'r1'));
    renderHome(me(owner));
    expect(
      await screen.findByText('This Institution could not be found. It may have been deactivated.'),
    ).toBeInTheDocument();
  });

  it('tells a blocked Owner why, and reads no card', async () => {
    homeApi.societyBlocks.mockResolvedValue([
      {
        id: 'b1',
        section: 'owners',
        institutionName: null,
        reason: 'Dues pending',
        blockedAt: '2026-12-20T04:30:00.000Z',
      },
    ]);
    renderHome(me({ ...owner, isBlocked: true }));
    expect(
      screen.getByText('Access to Sri Vidya Educational Society is blocked. Contact BravyNix support.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Reason: Dues pending')).toBeInTheDocument();
    expect(screen.getByText('Blocked on 20-12-2026 10:00')).toBeInTheDocument();
    expect(homeApi.home).not.toHaveBeenCalled();
    expect(homeApi.institutions).not.toHaveBeenCalled();
  });
});

describe('the Home of a teacher', () => {
  it('shows their own school, their day and their section', async () => {
    homeApi.home.mockResolvedValue(answer(teacherCards));
    renderHome(me(teacher));

    expect(await screen.findByText('Class teacher · 6 A')).toBeInTheDocument();
    expect(homeApi.home).toHaveBeenLastCalledWith({ institutionId: 'i-home' });
    expect(homeApi.institutions).not.toHaveBeenCalled();
    expect(homeApi.societyBlocks).not.toHaveBeenCalled();
    expect(within(section("Today's timetable")).getByText('09:00 to 09:45')).toBeInTheDocument();
    expect(screen.getByText('Diary entries due')).toBeInTheDocument();
    expect(within(section('My class')).getByText('37 of 40 present today')).toBeInTheDocument();
    expect(within(section('My class')).getByText('37 present · 3 not present')).toBeInTheDocument();
    expect(within(section('Diary entries')).getByText('6 A · 24-12-2026 · Priya Sharma')).toBeInTheDocument();
    expect(within(section('Recent exam results')).getByText('6 A · 36/40 passed')).toBeInTheDocument();
    expect(within(section('Recent exam results')).getByText('Class average: 72.5%')).toBeInTheDocument();
  });

  it.each([
    ['before the register is taken', { isSubmitted: false }, 'Register not taken yet'],
    ['on a holiday', { isHoliday: true, holidayTitle: 'Christmas' }, 'Holiday: Christmas'],
  ])('says how the section stands %s', async (_, change, words) => {
    const card = teacherCards.attendanceCard as Extract<HomeCards['attendanceCard'], { section: object }>;
    homeApi.home.mockResolvedValue(answer({ ...teacherCards, attendanceCard: { ...card, ...change } }));
    renderHome(me(teacher));
    expect(await screen.findByText(words)).toBeInTheDocument();
  });
});

describe('the Home of a parent', () => {
  const sibling = child({ studentId: 'c2', firstName: 'Arjun', className: null, sectionName: null });

  it('shows one child at a time', async () => {
    homeApi.home.mockResolvedValue(answer(childCards));
    renderHome(me(parent([child(), sibling])));

    expect(await screen.findByText('Diya today')).toBeInTheDocument();
    expect(homeApi.home).toHaveBeenLastCalledWith({ studentId: 'c1' });
    expect(screen.getByText('Present today')).toBeInTheDocument();
    expect(screen.getByText('96% attended this month')).toBeInTheDocument();
    expect(screen.getByText('1 Absent')).toBeInTheDocument();
    expect(screen.getByText('45.5 / 50 · 91% · Grade A1')).toBeInTheDocument();
    expect(within(section('Diary & homework')).getByText('Nothing written yet.')).toBeInTheDocument();
    expect(screen.queryByText('Diary entries due')).not.toBeInTheDocument();
    expect(screen.queryByText('Periods today')).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Choose a child'), 'c2');
    await waitFor(() => expect(homeApi.home).toHaveBeenLastCalledWith({ studentId: 'c2' }));
    expect(await screen.findByText('Sri Vidya High School · Not placed in a class yet')).toBeInTheDocument();
  });

  it('starts on a child whose data is open, and reads nothing of a blocked one', async () => {
    homeApi.home.mockResolvedValue(answer(childCards));
    renderHome(me(parent([child({ isBlocked: true }), sibling])));
    await waitFor(() => expect(homeApi.home).toHaveBeenLastCalledWith({ studentId: 'c2' }));

    homeApi.home.mockClear();
    await userEvent.selectOptions(screen.getByLabelText('Choose a child'), 'c1');
    expect(
      screen.getByText("Access to Diya's information is blocked. Contact the school."),
    ).toBeInTheDocument();
    expect(homeApi.home).not.toHaveBeenCalled();
    expect(screen.queryByText('Diya today')).not.toBeInTheDocument();
  });

  it('says where the fees are of a child who has left', () => {
    renderHome(me(parent([child({ feesOnly: true })])));
    expect(
      screen.getByText('Diya has left the school. Fees are shown in the phone app.'),
    ).toBeInTheDocument();
    expect(homeApi.home).not.toHaveBeenCalled();
  });

  it('says it once when every child is blocked', () => {
    renderHome(me(parent([child({ isBlocked: true })])));
    expect(
      screen.getByText("Access to your children's information is blocked. Contact the school."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Choose a child')).not.toBeInTheDocument();
    expect(homeApi.home).not.toHaveBeenCalled();
  });
});

describe('the banners', () => {
  it('opens only a web address', async () => {
    const banner = (id: string, linkUrl: string | null) => ({
      id,
      title: id,
      image: { url: `https://files.test/${id}.png` },
      linkUrl,
    });
    homeApi.home.mockResolvedValue(
      answer({
        ...base,
        banners: [banner('open', 'https://example.com/a'), banner('script', 'javascript:alert(1)')],
      }),
    );
    renderHome(me(teacher));
    const link = await screen.findByRole('link', { name: 'Advertisement: open' });
    expect(link).toHaveAttribute('href', 'https://example.com/a');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('img', { name: 'Advertisement: script' }).closest('a')).toBeNull();
  });
});

describe('where each period stands', () => {
  const lesson = (periodNo: number, startTime: string, endTime: string): HomeLesson => ({
    periodNo,
    label: null,
    startTime,
    endTime,
    isBreak: false,
    subject: null,
    teacher: null,
    sectionName: null,
    className: null,
  });
  const day = [lesson(1, '09:00', '09:45'), lesson(2, '09:45', '10:30'), lesson(3, '10:30', '11:15')];

  it.each([
    [8 * 60, ['next', 'later', 'later']],
    [9 * 60, ['now', 'next', 'later']],
    [9 * 60 + 45, ['past', 'now', 'next']],
    [11 * 60 + 15, ['past', 'past', 'past']],
  ])('at minute %i', (minute, expected) => {
    expect(standingsAt(day, minute)).toEqual(expected);
  });
});

describe('the share of fees collected', () => {
  const fees = { total: '1000.00', collected: '1.00', pending: '999.00', collectedPercent: 0.1 };

  it('is never 0 once something is in, never 100 while something is owed', () => {
    expect(shownPercent(fees)).toBe(1);
    expect(shownPercent({ ...fees, collected: '999.00', pending: '1.00', collectedPercent: 99.9 })).toBe(99);
    expect(shownPercent({ ...fees, collected: '0.00', collectedPercent: 0 })).toBe(0);
    expect(shownPercent({ ...fees, collectedPercent: null })).toBeNull();
  });
});

describe('the Home call', () => {
  const envelope = (meta: unknown, data: unknown = base) => ({ data, meta, requestId: 'r1' });

  it('says whether any card failed', async () => {
    const client = { request: vi.fn(), data: vi.fn() };
    const calls = createHomeApi(client as unknown as ApiClient);
    client.request.mockResolvedValueOnce(envelope({ failedCards: ['tiles'] }));
    await expect(calls.home({ studentId: 'c1' })).resolves.toEqual({ cards: base, isPartial: true });
    expect(client.request).toHaveBeenLastCalledWith('home', { query: { studentId: 'c1' } });
    client.request.mockResolvedValueOnce(envelope({ failedCards: [] }));
    await expect(calls.home({ studentId: 'c1' })).resolves.toEqual({ cards: base, isPartial: false });
    client.request.mockResolvedValueOnce(envelope(null, null));
    await expect(calls.home({ studentId: 'c1' })).rejects.toMatchObject({ code: 'UNEXPECTED_RESPONSE' });
  });
});
