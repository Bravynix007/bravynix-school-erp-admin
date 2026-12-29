import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type * as MeModule from '@/lib/auth/me';
import { todayIst } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { ClassroomAttendanceScreen, StudentAttendanceScreen } from './student-attendance-screen';
import type { CalendarDay, DayStatus, StudentDay, StudentMonth } from './types';

const api = vi.hoisted(() => ({ month: vi.fn(), day: vi.fn() }));
vi.mock('./attendance-api', () => ({ attendanceApi: api }));

const students = vi.hoisted(() => ({ get: vi.fn(), getInClassroom: vi.fn() }));
vi.mock('../students/students-api', () => ({ studentsApi: students }));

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

const asha = { id: 'st1', institutionId: 'i1', firstName: 'Asha', lastName: 'Rao' };

const day = (date: string, dayStatus: DayStatus, more: Partial<CalendarDay> = {}): CalendarDay => ({
  date,
  dayStatus,
  isWeekend: false,
  holidayTitle: null,
  ...more,
});

/** October 2026, which starts on a Thursday. */
const october = (more: Partial<StudentMonth> = {}): StudentMonth => ({
  month: '2026-10',
  summary: {
    presentDays: 1,
    absentDays: 2,
    lateDays: 3,
    halfDays: 5,
    leaveDays: 6,
    holidays: 7,
    notMarkedDays: 4,
    attendancePercentage: 81.65,
  },
  yearToDate: { attendancePercentage: 99.96 },
  days: [
    day('2026-10-01', 'present'),
    day('2026-10-02', 'holiday', { holidayTitle: 'Gandhi Jayanti' }),
    day('2026-10-03', 'absent'),
    day('2026-10-04', 'not_marked', { isWeekend: true }),
    day('2026-10-05', 'not_marked'),
    day('2026-10-06', 'not_enrolled'),
  ],
  ...more,
});

const marked: StudentDay = {
  ...day('2026-10-03', 'absent'),
  section: { id: 's5a', name: 'A', className: 'Class 5' },
  markedBy: { displayName: 'Meera Nair' },
  markedAt: '2026-10-03T04:45:00.000Z',
  lastCorrectedAt: '2026-10-04T05:00:00.000Z',
};

const unmarked: StudentDay = {
  ...day('2026-10-05', 'not_marked'),
  section: { id: 's5a', name: 'A', className: 'Class 5' },
  markedBy: null,
  markedAt: null,
  lastCorrectedAt: null,
};

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/students/attendance?id=st1&month=2026-10');
  signedIn.roleCode = 3;
  students.get.mockResolvedValue(asha);
  students.getInClassroom.mockResolvedValue(asha);
  api.month.mockResolvedValue(october());
  api.day.mockResolvedValue(marked);
});

function show(Screen: React.ComponentType = StudentAttendanceScreen) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <WordsProvider>
        <Screen />
      </WordsProvider>
    </QueryClientProvider>
  );
  // A new element each time, so the page reads the address again.
  const view = render(tree());
  return {
    client,
    /** As the page does after the address changes. */
    again: () => view.rerender(tree()),
    /** Everything shown is read again, as when the person comes back to the tab. */
    reread: () => act(() => client.invalidateQueries()),
  };
}

const dayName = (date: string, status: string) => inEnglish('attendanceCalendarDay', { date, status });
const dayButton = (date: string, status: Parameters<typeof inEnglish>[0]) =>
  screen.findByRole('button', { name: dayName(date, inEnglish(status)) });
/** What a day shows the eye: its number and letters. */
const shown = (button: HTMLElement) =>
  [...button.querySelectorAll('[aria-hidden="true"]')].map((part) => part.textContent).join('');
const month = (name: string) => screen.findByRole('heading', { level: 2, name });
const retry = () => screen.getByRole('button', { name: inEnglish('retry') });

describe("a student's month", () => {
  it('shows the rates, each day in words and the days of each status', async () => {
    show();

    expect(await month('October 2026')).toBeInTheDocument();
    expect(shown(await dayButton('01-10-2026', 'attendanceMarkPresent'))).toBe(
      `1${inEnglish('attendanceMarkPresentShort')}`,
    );
    const holiday = screen.getByRole('button', {
      name: dayName('02-10-2026', inEnglish('attendanceHoliday', { title: 'Gandhi Jayanti' })),
    });
    expect(shown(holiday)).toBe(`2${inEnglish('attendanceCalendarHolidayShort')}`);
    expect(shown(await dayButton('04-10-2026', 'attendanceCalendarWeeklyOff'))).toBe('4');
    expect(await dayButton('05-10-2026', 'attendanceCalendarNotMarked')).toBeInTheDocument();
    expect(await dayButton('06-10-2026', 'attendanceCalendarNotEnrolled')).toBeInTheDocument();
    // A day the server says nothing of is not marked.
    expect(await dayButton('31-10-2026', 'attendanceCalendarNotMarked')).toBeInTheDocument();
    // The 1st is under Thursday, the fourth column of a week that starts on Monday.
    expect((await dayButton('01-10-2026', 'attendanceMarkPresent')).closest('li')).toHaveStyle({
      gridColumnStart: '4',
    });

    // To the two decimals the server sends, as in the app.
    expect(screen.getByText(inEnglish('attendanceCalendarRate', { percent: '81.65' }))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('attendanceCalendarRate', { percent: '99.96' }))).toBeInTheDocument();
    for (const [status, days] of [
      ['attendanceMarkPresent', 1],
      ['attendanceMarkAbsent', 2],
      ['attendanceMarkLate', 3],
      ['attendanceCalendarPartial', 5],
      ['attendanceMarkLeave', 6],
      ['attendanceHolidayUntitled', 7],
      ['attendanceCalendarNotMarked', 4],
    ] as const) {
      expect(
        screen.getByText(inEnglish('attendanceCalendarLegend', { status: inEnglish(status), days })),
      ).toBeInTheDocument();
    }
    expect(screen.getByText('Asha Rao', { selector: 'span.block' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/students/view?id=st1',
    );
    expect(api.month).toHaveBeenCalledExactlyOnceWith('st1', '2026-10');
  });

  it('says a marked weekly off by its mark, and an unknown status as not marked', async () => {
    api.month.mockResolvedValue(
      october({
        days: [day('2026-10-04', 'present', { isWeekend: true }), day('2026-10-07', 'excused' as DayStatus)],
      }),
    );
    show();

    expect(await dayButton('04-10-2026', 'attendanceMarkPresent')).toBeInTheDocument();
    expect(shown(await dayButton('07-10-2026', 'attendanceCalendarNotMarked'))).toBe('7');
  });

  it('says so when no day was marked', async () => {
    const none = october();
    none.summary.attendancePercentage = null;
    none.yearToDate.attendancePercentage = null;
    api.month.mockResolvedValue(none);
    show();

    expect(await screen.findAllByText(inEnglish('attendanceCalendarNoRate'))).toHaveLength(2);
  });

  it('steps to another month, which the address then names', async () => {
    show();
    await dayButton('01-10-2026', 'attendanceMarkPresent');

    api.month.mockResolvedValue(october({ month: '2026-09', days: [] }));
    await userEvent.click(screen.getByRole('button', { name: inEnglish('eventsPreviousMonth') }));

    expect(await month('September 2026')).toBeInTheDocument();
    expect(await dayButton('30-09-2026', 'attendanceCalendarNotMarked')).toBeInTheDocument();
    expect(api.month).toHaveBeenLastCalledWith('st1', '2026-09');
    expect(window.location.search).toBe('?id=st1&month=2026-09');

    await userEvent.click(screen.getByRole('button', { name: inEnglish('eventsNextMonth') }));
    await userEvent.click(screen.getByRole('button', { name: inEnglish('eventsNextMonth') }));
    expect(await month('November 2026')).toBeInTheDocument();
  });

  it.each(['2026-13', 'last', ''])('opens on the month of today for %o in the address', async (value) => {
    window.history.replaceState(null, '', `/school/students/attendance?id=st1&month=${value}`);
    show();

    await waitFor(() => expect(api.month).toHaveBeenCalledWith('st1', todayIst().slice(0, 7)));
  });

  it('keeps the month buttons for a month no year holds, with nothing to try again', async () => {
    api.month.mockRejectedValue(refused(422, 'OUTSIDE_ACADEMIC_YEAR'));
    show();

    expect(await screen.findByText(inEnglish('errorAttendanceCalendarOutsideYear'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('retry') })).not.toBeInTheDocument();
    api.month.mockResolvedValue(october({ month: '2026-09', days: [] }));
    await userEvent.click(screen.getByRole('button', { name: inEnglish('eventsPreviousMonth') }));

    expect(await dayButton('01-09-2026', 'attendanceCalendarNotMarked')).toBeInTheDocument();
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'errorAttendanceCalendarNotAssigned'],
    [404, 'NOT_FOUND', 'errorAttendanceCalendarNotFound'],
  ] as const)('shows nothing read before once the month is refused (%i %s)', async (status, code, words) => {
    const view = show();
    await dayButton('01-10-2026', 'attendanceMarkPresent');

    api.month.mockRejectedValue(refused(status, code));
    await view.reread();

    expect(await screen.findByText(inEnglish(words))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /01-10-2026/ })).not.toBeInTheDocument();
  });

  it('keeps a month that could not be read again, and says it may be out of date', async () => {
    const view = show();
    await dayButton('01-10-2026', 'attendanceMarkPresent');

    api.month.mockRejectedValue(ApiError.network(null));
    await view.reread();

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(await dayButton('01-10-2026', 'attendanceMarkPresent')).toBeInTheDocument();
  });

  it('shows nothing of a student once they are refused', async () => {
    const view = show();
    await dayButton('01-10-2026', 'attendanceMarkPresent');

    students.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await view.reread();

    expect(await screen.findByText(inEnglish('errorStudentProfileNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /01-10-2026/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('shows no month of the student looked at before', async () => {
    const view = show();
    await dayButton('01-10-2026', 'attendanceMarkPresent');

    students.get.mockResolvedValue({ ...asha, id: 'st2', firstName: 'Ravi' });
    api.month.mockReturnValue(new Promise(() => {}));
    window.history.replaceState(null, '', '/school/students/attendance?id=st2&month=2026-10');
    view.again();

    await waitFor(() => expect(api.month).toHaveBeenLastCalledWith('st2', '2026-10'));
    expect(screen.queryByRole('button', { name: /01-10-2026/ })).not.toBeInTheDocument();
  });

  it('reads the month again after a failure', async () => {
    api.month.mockRejectedValueOnce(ApiError.network(null));
    show();
    await screen.findByText(inEnglish('errorNetwork'));

    await userEvent.click(retry());

    expect(await dayButton('01-10-2026', 'attendanceMarkPresent')).toBeInTheDocument();
  });

  it('reads no month of a student who cannot be found', async () => {
    students.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();

    expect(await screen.findByText(inEnglish('errorStudentProfileNotFound'))).toBeInTheDocument();
    expect(api.month).not.toHaveBeenCalled();
  });

  it('is not for a Teacher at the address of the setup pages', () => {
    signedIn.roleCode = 4;
    show();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(students.get).not.toHaveBeenCalled();
  });
});

describe("a teacher's student", () => {
  beforeEach(() => {
    signedIn.roleCode = 4;
  });

  it('is read from their own sections, under My students', async () => {
    show(ClassroomAttendanceScreen);

    expect(await dayButton('01-10-2026', 'attendanceMarkPresent')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: inEnglish('classroomTitle') })).toHaveAttribute(
      'href',
      '/school/my-students',
    );
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/my-students/view?id=st1',
    );
    expect(students.get).not.toHaveBeenCalled();
  });

  it('says when the student is no longer theirs', async () => {
    students.getInClassroom.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    show(ClassroomAttendanceScreen);

    expect(await screen.findByText(inEnglish('errorNotAssigned'))).toBeInTheDocument();
    expect(api.month).not.toHaveBeenCalled();
  });

  it('is not a page of an Admin', () => {
    signedIn.roleCode = 3;
    show(ClassroomAttendanceScreen);

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
  });
});

describe('a day', () => {
  const open = async (date: string, status: Parameters<typeof inEnglish>[0]) => {
    await userEvent.click(await dayButton(date, status));
    return within(screen.getByRole('dialog', { name: inEnglish('attendanceDayTitle') }));
  };

  it('says who marked it and when, and leads to its register', async () => {
    show();

    const dialog = await open('03-10-2026', 'attendanceMarkAbsent');

    expect(await dialog.findByText('Meera Nair')).toBeInTheDocument();
    expect(dialog.getByText('Class 5 · A')).toBeInTheDocument();
    expect(dialog.getByText('03-10-2026')).toBeInTheDocument();
    expect(dialog.getByText('03-10-2026 10:15')).toBeInTheDocument();
    expect(dialog.getByText('04-10-2026 10:30')).toBeInTheDocument();
    expect(dialog.queryByText(inEnglish('attendanceDayNoRegister'))).not.toBeInTheDocument();
    expect(dialog.getByRole('link', { name: inEnglish('attendanceDayCorrect') })).toHaveAttribute(
      'href',
      '/school/attendance?institution=i1&section=s5a&date=2026-10-03',
    );
    expect(api.day).toHaveBeenCalledExactlyOnceWith('st1', '2026-10-03');

    await userEvent.click(dialog.getByRole('button', { name: inEnglish('webClose') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await dayButton('03-10-2026', 'attendanceMarkAbsent')).toHaveFocus();
  });

  it('is kept by student and date, and read again when opened again', async () => {
    const view = show();
    const dialog = await open('03-10-2026', 'attendanceMarkAbsent');
    await dialog.findByText('Meera Nair');
    expect(view.client.getQueryData(['school', 'attendance', 'student', 'st1', '2026-10-03'])).toEqual(
      marked,
    );

    await userEvent.click(dialog.getByRole('button', { name: inEnglish('webClose') }));
    api.day.mockResolvedValue({ ...marked, markedBy: { displayName: 'Suresh Iyer' } });
    const again = await open('03-10-2026', 'attendanceMarkAbsent');

    expect(await again.findByText('Suresh Iyer')).toBeInTheDocument();
    expect(api.day).toHaveBeenCalledTimes(2);
  });

  it('offers no register for a day marked without a section', async () => {
    api.day.mockResolvedValue({ ...marked, section: null });
    show();

    const dialog = await open('03-10-2026', 'attendanceMarkAbsent');

    expect(await dialog.findByText('Meera Nair')).toBeInTheDocument();
    expect(dialog.queryByRole('link')).not.toBeInTheDocument();
  });

  it('says nothing of a register for a day before the student was on the roll', async () => {
    api.day.mockResolvedValue({ ...unmarked, ...day('2026-10-06', 'not_enrolled'), section: null });
    show();

    const dialog = await open('06-10-2026', 'attendanceCalendarNotEnrolled');

    expect(await dialog.findByText(inEnglish('attendanceCalendarNotEnrolled'))).toBeInTheDocument();
    expect(dialog.queryByText(inEnglish('attendanceDayNoRegister'))).not.toBeInTheDocument();
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'errorAttendanceCalendarNotAssigned'],
    [404, 'NOT_FOUND', 'errorAttendanceCalendarNotFound'],
  ] as const)('says why the day is refused (%i %s)', async (status, code, words) => {
    api.day.mockRejectedValue(refused(status, code));
    show();

    const dialog = await open('03-10-2026', 'attendanceMarkAbsent');

    expect(await dialog.findByText(inEnglish(words))).toBeInTheDocument();
  });

  it('offers no register for a day without one', async () => {
    api.day.mockResolvedValue(unmarked);
    show();

    const dialog = await open('05-10-2026', 'attendanceCalendarNotMarked');

    expect(await dialog.findByText(inEnglish('attendanceDayNoRegister'))).toBeInTheDocument();
    expect(dialog.queryByRole('link')).not.toBeInTheDocument();
    expect(dialog.queryByText(inEnglish('attendanceDayMarkedBy'))).not.toBeInTheDocument();
  });

  it('names a holiday, and misses no register on it', async () => {
    api.day.mockResolvedValue({
      ...unmarked,
      ...day('2026-10-02', 'holiday', { holidayTitle: 'Gandhi Jayanti', isWeekend: true }),
    });
    show();
    await userEvent.click(
      await screen.findByRole('button', {
        name: dayName('02-10-2026', inEnglish('attendanceHoliday', { title: 'Gandhi Jayanti' })),
      }),
    );
    const dialog = within(screen.getByRole('dialog'));

    expect(
      await dialog.findByText(inEnglish('attendanceHoliday', { title: 'Gandhi Jayanti' })),
    ).toBeInTheDocument();
    expect(dialog.getByText(inEnglish('attendanceCalendarWeeklyOff'))).toBeInTheDocument();
    expect(dialog.queryByText(inEnglish('attendanceDayNoRegister'))).not.toBeInTheDocument();
  });

  it('is read again after a failure, with the keyboard kept in the dialog', async () => {
    api.day.mockRejectedValueOnce(ApiError.network(null));
    show();
    const dialog = await open('03-10-2026', 'attendanceMarkAbsent');
    await dialog.findByText(inEnglish('errorNetwork'));

    await userEvent.click(dialog.getByRole('button', { name: inEnglish('retry') }));

    expect(await dialog.findByText('Meera Nair')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});
