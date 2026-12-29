import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as DateModule from '@/lib/format/date';
import type * as MeModule from '@/lib/auth/me';
import { addDays, todayIst } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { RegisterScreen } from './register-screen';
import type { Roster, RosterStudent } from './types';

const api = vi.hoisted(() => ({
  sections: vi.fn(),
  roster: vi.fn(),
  submit: vi.fn(),
  correct: vi.fn(),
  voidRegister: vi.fn(),
}));
vi.mock('./attendance-api', () => ({ attendanceApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

/**
 * Next's search params do not follow what a screen writes into the address. A test that depends on that keeps here
 * what they said; otherwise they read the address, as after a page was opened.
 */
const nextSearch = vi.hoisted(() => ({ kept: undefined as string | undefined }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nextSearch.kept ?? window.location.search),
}));

// One day for the whole file: else a run that crosses midnight in India draws another day than the one expected.
vi.mock('@/lib/format/date', async (original) => {
  const dates = await original<typeof DateModule>();
  const day = dates.todayIst();
  return { ...dates, todayIst: (now?: Date) => (now ? dates.todayIst(now) : day) };
});

/** 2 an Owner, 3 an Institution Admin, 4 a Teacher, 5 a Parent. */
const signedIn = vi.hoisted(() => ({ roleCode: 3, homeInstitutionId: undefined as string | undefined }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { ...signedIn, societyId: 's1' } }, person: { id: 'me' } },
  }),
}));

const today = todayIst();

const student = (number: number, first: string, overrides: Partial<RosterStudent> = {}): RosterStudent => ({
  studentId: `st${number}`,
  studentEnrolmentId: `e${number}`,
  rollNumber: String(number),
  firstName: first,
  lastName: 'Rao',
  photoFileId: null,
  attendanceStatus: 1,
  ...overrides,
});

const roll = (overrides: Partial<Roster> = {}): Roster => ({
  isHoliday: false,
  holidayTitle: null,
  canMark: true,
  existingSession: null,
  students: [student(1, 'Asha'), student(2, 'Bina'), student(3, 'Chetan')],
  ...overrides,
});

const session = {
  id: 'r1',
  version: 4,
  submittedBy: { displayName: 'Meera Nair' },
  submittedAt: '2026-10-23T04:45:00.000Z',
};

const taken = (overrides: Partial<Roster> = {}): Roster =>
  roll({
    canMark: false,
    existingSession: session,
    students: [student(1, 'Asha'), student(2, 'Bina', { attendanceStatus: 2 }), student(3, 'Chetan')],
    ...overrides,
  });

const oneSection = [{ classId: 'c5', className: 'Class 5', sections: [{ id: 's5a', displayName: 'A' }] }];
const twoClasses = [
  {
    classId: 'c5',
    className: 'Class 5',
    sections: [
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ],
  },
  { classId: 'c6', className: 'Class 6', sections: [{ id: 's6a', displayName: 'C' }] },
  { classId: 'c7', className: 'Class 7', sections: [] },
];

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

/** What the server holds of the register, which a test changes as a write would. */
let held: Roster;

beforeEach(() => {
  vi.resetAllMocks();
  nextSearch.kept = undefined;
  window.history.replaceState(null, '', '/school/attendance');
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  signedIn.homeInstitutionId = undefined;
  held = roll();
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  api.sections.mockResolvedValue(oneSection);
  api.roster.mockImplementation(async () => structuredClone(held));
});

/** The page, over what `client` has read before: the same one as a person who comes back to it has. */
function open(
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  }),
) {
  const { unmount } = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <RegisterScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { client, unmount };
}

const show = (client?: QueryClient) => open(client).client;

/** The banner that says why something was refused. The toasts have a live region of their own. */
const banner = async (key: Parameters<typeof inEnglish>[0], at: HTMLElement = document.body) =>
  (await within(at).findByText(inEnglish(key))).closest('[role="alert"]');
/** The keyboard is still on the page, not dropped to its top. */
const keptFocus = () => waitFor(() => expect(document.activeElement).not.toBe(document.body));
const button = (name: Parameters<typeof inEnglish>[0]) =>
  screen.getByRole('button', { name: inEnglish(name) });
const marksOf = async (name: string) => within(await screen.findByRole('group', { name }));
const press = async (name: string, mark: Parameters<typeof inEnglish>[0]) =>
  userEvent.click((await marksOf(name)).getByRole('button', { name: inEnglish(mark) }));
/** The line that says who took the register, whose date is a part of its own so that it does not break. */
const takenBy = () =>
  screen.getByText(
    (_, element) =>
      element?.textContent ===
        inEnglish('attendanceTakenBy', { name: 'Meera Nair', time: '23-10-2026 10:15' }) &&
      element.querySelector(':scope > .whitespace-nowrap')?.textContent === '23-10-2026 10:15',
  );
const summary = (present: number, total: number) =>
  screen.getByText(inEnglish('attendanceSummaryTitle', { present, total }), { selector: 'p' });
const dateField = () => screen.getByLabelText(inEnglish('attendanceDate'));
const choose = (label: 'studentClass' | 'studentSection', option: string) =>
  userEvent.selectOptions(
    screen.getByLabelText(inEnglish(label)),
    screen.getByRole('option', { name: option }),
  );

describe('taking a register', () => {
  it('sends those who are not Present, and then shows the register as taken', async () => {
    api.submit.mockImplementation(async () => {
      held = taken();
      return { rosterCount: 3 };
    });
    const client = show();
    // A student's calendar that was read before.
    const month = ['school', 'attendance', 'student', 'st2', '2026-10'];
    client.setQueryData(month, {});

    await press('Bina Rao', 'attendanceMarkAbsent');
    await press('Chetan Rao', 'attendanceMarkHalfDay');
    expect(summary(1, 3)).toBeInTheDocument();
    for (const mark of ['attendanceMarkAbsent', 'attendanceMarkHalfDay'] as const) {
      expect(
        screen.getByText(inEnglish('attendanceMarkCount', { mark: inEnglish(mark), count: 1 })),
      ).toBeInTheDocument();
    }
    expect((await marksOf('Bina Rao')).getByRole('button', { pressed: true })).toHaveAccessibleName(
      inEnglish('attendanceMarkAbsent'),
    );
    await userEvent.click(button('attendanceSubmit'));

    expect(await screen.findByText(inEnglish('attendanceSubmitted', { count: 3 }))).toBeInTheDocument();
    expect(client.getQueryState(month)?.isInvalidated).toBe(true);
    expect(api.submit).toHaveBeenCalledExactlyOnceWith(
      {
        sectionId: 's5a',
        attendanceDate: today,
        rosterCount: 3,
        exceptions: [
          { studentEnrolmentId: 'e2', attendanceStatus: 2 },
          { studentEnrolmentId: 'e3', attendanceStatus: 4 },
        ],
      },
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(takenBy()).toBeInTheDocument();
    expect(button('attendanceSaveCorrections')).toHaveAttribute('aria-disabled', 'true');
    // The marks are those of the register, not those set before it was read.
    expect(summary(2, 3)).toBeInTheDocument();
  });

  it('sends the same key again after a lost answer, and a new one for another attempt', async () => {
    api.submit.mockRejectedValue(ApiError.network(null));
    show();

    await press('Bina Rao', 'attendanceMarkLate');
    await userEvent.click(button('attendanceSubmit'));
    const code = await screen.findByText(ApiError.network(null).code);
    await userEvent.click(button('attendanceSubmit'));
    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(2));
    expect(api.submit.mock.calls[1]![1]).toBe(api.submit.mock.calls[0]![1]);

    // A changed mark says the refusal no longer, and is another send.
    await press('Bina Rao', 'attendanceMarkLeave');
    expect(code).not.toBeInTheDocument();
    await userEvent.click(button('attendanceSubmit'));
    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(3));
    expect(api.submit.mock.calls[2]![1]).not.toBe(api.submit.mock.calls[0]![1]);
  });

  it('takes the day again, with a key of its own, after its register is voided', async () => {
    api.submit.mockImplementation(async () => {
      held = taken({ students: held.students });
      return { rosterCount: 3 };
    });
    api.voidRegister.mockImplementation(async () => {
      held = roll();
    });
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    await userEvent.click(button('attendanceSubmit'));
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('attendanceVoid') }));
    await userEvent.type(screen.getByRole('textbox'), 'Wrong section');
    await userEvent.click(button('attendanceVoidConfirm'));
    expect(await screen.findByText(inEnglish('attendanceVoided'))).toBeInTheDocument();
    await userEvent.click(button('attendanceSubmit'));

    await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(2));
    expect(api.submit.mock.calls[1]![1]).not.toBe(api.submit.mock.calls[0]![1]);
  });

  it('reads the roll again when it was out of date, and says why over it', async () => {
    api.submit.mockImplementation(async () => {
      held = roll({ students: [...held.students, student(4, 'Divya')] });
      throw refused(409, 'ROSTER_CHANGED');
    });
    show();

    await press('Bina Rao', 'attendanceMarkAbsent');
    await userEvent.click(button('attendanceSubmit'));

    expect(await screen.findByRole('group', { name: 'Divya Rao' })).toBeInTheDocument();
    expect(await banner('errorAttendanceRosterChanged')).toBeInTheDocument();
    // The list was read again: the marks are to be checked and set over it.
    expect(summary(4, 4)).toBeInTheDocument();
  });

  it('says a register taken meanwhile over it, for one who cannot correct it', async () => {
    signedIn.roleCode = 4;
    signedIn.homeInstitutionId = 'i1';
    api.submit.mockImplementation(async () => {
      held = roll({ canMark: false });
      throw refused(422, 'ATTENDANCE_ALREADY_SUBMITTED');
    });
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    await userEvent.click(button('attendanceSubmit'));

    expect(await screen.findByText(inEnglish('errorAttendanceTaken'))).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Asha Rao' })).not.toBeInTheDocument();
    await keptFocus();
  });

  it('keeps every choice waiting while a send is on its way', async () => {
    let finish = (_: { rosterCount: number }) => {};
    api.submit.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    await userEvent.click(button('attendanceSubmit'));
    await userEvent.click(button('attendanceSubmit'));
    await press('Asha Rao', 'attendanceMarkAbsent');

    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(summary(3, 3)).toBeInTheDocument();
    expect(screen.getByLabelText(inEnglish('studentClass'))).toBeDisabled();
    expect(screen.getByLabelText(inEnglish('studentSection'))).toBeDisabled();
    expect(dateField()).toBeDisabled();
    finish({ rosterCount: 3 });
    await waitFor(() => expect(dateField()).toBeEnabled());
  });

  it('is not read again behind the person, so their marks stand', async () => {
    show();
    await press('Asha Rao', 'attendanceMarkAbsent');

    held = roll({ students: [student(9, 'Esha')] });
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    focusManager.setFocused(undefined);

    expect(api.roster).toHaveBeenCalledTimes(1);
    expect(summary(2, 3)).toBeInTheDocument();
  });
});

describe('a second press before the screen has drawn the first', () => {
  /** Both presses land in one task, so no button is disabled between them. */
  const pressBoth = (first: HTMLElement, second: HTMLElement) =>
    act(() => {
      first.click();
      second.click();
    });
  const markButton = async (name: string, mark: Parameters<typeof inEnglish>[0]) =>
    (await marksOf(name)).getByRole('button', { name: inEnglish(mark) });

  it.each(['the button again', 'a mark'])(
    'still says how a send ended, when the second is on %s',
    async (on) => {
      api.submit.mockRejectedValue(ApiError.network(null));
      show();
      const absent = await markButton('Asha Rao', 'attendanceMarkAbsent');
      const send = button('attendanceSubmit');

      await pressBoth(send, on === 'a mark' ? absent : send);

      expect(await banner('errorNetwork')).toBeInTheDocument();
      expect(api.submit).toHaveBeenCalledTimes(1);
      // A mark waits for the send under way, as it does once the screen has drawn it.
      expect(summary(3, 3)).toBeInTheDocument();

      // And the next send goes: the first one is not held for ever.
      await userEvent.click(send);
      await waitFor(() => expect(api.submit).toHaveBeenCalledTimes(2));
    },
  );

  it.each(['attendanceSaveCorrections', 'attendanceVoid'] as const)(
    'still says a correction was saved, when the second is on %s',
    async (on) => {
      held = taken();
      api.correct.mockImplementation(async () => {
        held = taken({ existingSession: { ...session, version: 5 } });
      });
      show();
      await press('Asha Rao', 'attendanceMarkLate');

      await pressBoth(button('attendanceSaveCorrections'), button(on));

      expect(await screen.findByText(inEnglish('attendanceCorrected'))).toBeInTheDocument();
      expect(api.correct).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );
});

describe('a register already taken', () => {
  it('sends only the marks that changed, with its version', async () => {
    held = taken();
    api.correct.mockImplementation(async () => {
      held = taken({ existingSession: { ...session, version: 5 } });
    });
    show();

    await press('Asha Rao', 'attendanceMarkLate');
    // Back to what it was: not a change.
    await press('Bina Rao', 'attendanceMarkPresent');
    await press('Bina Rao', 'attendanceMarkAbsent');
    await userEvent.click(button('attendanceSaveCorrections'));

    expect(await screen.findByText(inEnglish('attendanceCorrected'))).toBeInTheDocument();
    expect(api.correct).toHaveBeenCalledExactlyOnceWith('r1', 4, [
      { studentEnrolmentId: 'e1', attendanceStatus: 3 },
    ]);
    expect(api.roster).toHaveBeenCalledTimes(2);
  });

  it('says a register of an earlier year is not theirs to correct', async () => {
    signedIn.roleCode = 4;
    signedIn.homeInstitutionId = 'i1';
    held = taken();
    api.correct.mockRejectedValue(refused(403, 'FORBIDDEN'));
    show();

    await press('Asha Rao', 'attendanceMarkLate');
    expect(screen.queryByRole('button', { name: inEnglish('attendanceVoid') })).not.toBeInTheDocument();
    await userEvent.click(button('attendanceSaveCorrections'));

    expect(await banner('errorAttendanceOlderYear')).toBeInTheDocument();
    // What they set is still there to see.
    expect(summary(1, 3)).toBeInTheDocument();
  });

  it('is voided only with a reason of five characters or more', async () => {
    held = taken();
    api.voidRegister.mockImplementation(async () => {
      held = roll();
    });
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('attendanceVoid') }));
    const reason = screen.getByRole('textbox', { name: inEnglish('attendanceVoidReason') });
    await userEvent.type(reason, '  no  ');
    await userEvent.click(button('attendanceVoidConfirm'));
    expect(screen.getByText(inEnglish('attendanceVoidReasonShort'))).toBeInTheDocument();
    expect(api.voidRegister).not.toHaveBeenCalled();

    await userEvent.clear(reason);
    await userEvent.type(reason, '  Wrong day  ');
    await userEvent.click(button('attendanceVoidConfirm'));

    expect(await screen.findByText(inEnglish('attendanceVoided'))).toBeInTheDocument();
    expect(api.voidRegister).toHaveBeenCalledExactlyOnceWith('r1', 4, 'Wrong day');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('attendanceSubmit')).toBeInTheDocument();
    await keptFocus();
  });

  it('closes the question when the register changed meanwhile, and shows it as it is', async () => {
    held = taken();
    api.voidRegister.mockImplementation(async () => {
      held = roll();
      throw refused(409, 'SESSION_VOIDED');
    });
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('attendanceVoid') }));
    await userEvent.type(screen.getByRole('textbox'), 'Wrong day');
    await userEvent.click(button('attendanceVoidConfirm'));

    expect(await banner('errorAttendanceVoided')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('attendanceSubmit')).toBeInTheDocument();
    await keptFocus();
  });

  it('keeps the question open for any other refusal, and forgets it once closed', async () => {
    held = taken();
    api.voidRegister.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('attendanceVoid') }));
    await userEvent.type(screen.getByRole('textbox'), 'Wrong day');
    await userEvent.click(button('attendanceVoidConfirm'));

    const dialog = screen.getByRole('dialog');
    expect(await banner('errorAttendanceNotAssigned', dialog)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: inEnglish('cancel') }));
    expect(screen.queryByText(inEnglish('errorAttendanceNotAssigned'))).not.toBeInTheDocument();
  });

  it('is only read at an Institution that is not the Teacher’s own', async () => {
    signedIn.roleCode = 4;
    signedIn.homeInstitutionId = 'i2';
    held = taken();
    show();

    expect(await screen.findByText(inEnglish('attendanceViewOnly'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('attendanceMarkAbsent'))).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Asha Rao' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: inEnglish('attendanceSaveCorrections') }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/my-students/view?id=st1',
    );
  });
});

describe('a day that cannot be marked', () => {
  it.each([
    [{ isHoliday: true, holidayTitle: 'Dasara' }, inEnglish('attendanceHoliday', { title: 'Dasara' })],
    [{ isHoliday: true }, inEnglish('attendanceHolidayUntitled')],
    [{}, inEnglish('attendanceClosed')],
  ])('shows only why: %o', async (overrides, why) => {
    held = roll({ canMark: false, ...overrides });
    show();

    expect(await screen.findByText(why)).toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('attendanceSubmit') })).not.toBeInTheDocument();
  });

  it('says one who does not mark here only reads', async () => {
    signedIn.roleCode = 4;
    signedIn.homeInstitutionId = 'i2';
    held = roll({ canMark: false });
    show();

    expect(await screen.findByText(inEnglish('attendanceViewOnly'))).toBeInTheDocument();
    expect(screen.queryByText(inEnglish('attendanceClosed'))).not.toBeInTheDocument();
  });

  it('says a section with no student on that day has none, and sends nothing', async () => {
    held = roll({ students: [] });
    show();

    expect(await screen.findByText(inEnglish('attendanceNoStudentsTitle'))).toBeInTheDocument();
    await userEvent.click(button('attendanceSubmit'));
    expect(api.submit).not.toHaveBeenCalled();
  });
});

describe('choosing what to mark', () => {
  it('asks for a class and a section, offering only classes that have sections', async () => {
    api.sections.mockResolvedValue(twoClasses);
    show();

    expect(await screen.findByText(inEnglish('attendancePickTitle'))).toBeInTheDocument();
    expect(api.roster).not.toHaveBeenCalled();
    expect(screen.queryByRole('option', { name: 'Class 7' })).not.toBeInTheDocument();
    await choose('studentClass', 'Class 5');
    expect(api.roster).not.toHaveBeenCalled();
    await choose('studentSection', 'B');
    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(api.roster).toHaveBeenCalledWith('s5b', today);
    expect(window.location.search).toBe('?section=s5b');

    // The one section of another class is chosen with it.
    await choose('studentClass', 'Class 6');
    await waitFor(() => expect(api.roster).toHaveBeenCalledWith('s6a', today));
  });

  it('opens on the section and day of the address', async () => {
    const day = addDays(today, -3);
    window.history.replaceState(null, '', `/school/attendance?section=s5b&date=${day}`);
    api.sections.mockResolvedValue(twoClasses);
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(api.roster).toHaveBeenCalledExactlyOnceWith('s5b', day);
    expect(screen.getByLabelText(inEnglish('studentClass'))).toHaveValue('c5');
    expect(dateField()).toHaveValue(day);
  });

  it('takes today for a day of the address that cannot be chosen', async () => {
    window.history.replaceState(null, '', `/school/attendance?date=${addDays(today, 1)}`);
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(api.roster).toHaveBeenCalledExactlyOnceWith('s5a', today);
  });

  it('opens a day of an earlier year that a link names', async () => {
    const day = addDays(today, -400);
    window.history.replaceState(null, '', `/school/attendance?section=s5a&date=${day}`);
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(api.roster).toHaveBeenCalledExactlyOnceWith('s5a', day);
    expect(dateField()).toHaveValue(day);
    expect(screen.queryByText(inEnglish('errorAttendanceOutsideYear'))).not.toBeInTheDocument();
  });

  it.each(['2026-02-30', 'yesterday'])(
    'takes today for %j in the address, which is no day',
    async (value) => {
      window.history.replaceState(null, '', `/school/attendance?date=${value}`);
      show();

      await screen.findByRole('group', { name: 'Asha Rao' });
      expect(api.roster).toHaveBeenCalledExactlyOnceWith('s5a', today);
    },
  );

  it.each([
    ['i1', 'i1'],
    ['gone', 'i2'],
  ])('opens at the Institution a link names (%s), and keeps the one chosen', async (named, opened) => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    // Not the first of the list, which an unreachable one must not be taken for.
    window.sessionStorage.setItem('school.institution.s1', 'i2');
    window.history.replaceState(null, '', `/school/attendance?institution=${named}&section=s5a`);
    show();

    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(api.sections).toHaveBeenCalledExactlyOnceWith(opened);
    expect(window.sessionStorage.getItem('school.institution.s1')).toBe('i2');
  });

  it.each([
    ['', 'chooseDate'],
    [addDays(today, 1), 'errorAttendanceFuture'],
    [addDays(today, -400), 'errorAttendanceOutsideYear'],
  ] as const)('shows no roll for the date %j, and says why', async (value, why) => {
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });

    fireEvent.change(dateField(), { target: { value } });

    expect(screen.getByText(inEnglish(why))).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Asha Rao' })).not.toBeInTheDocument();
    expect(api.roster).toHaveBeenCalledTimes(1);
  });

  it('gives a teacher the pages of their classroom for the students', async () => {
    signedIn.roleCode = 4;
    signedIn.homeInstitutionId = 'i1';
    show();

    expect(await screen.findByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/my-students/view?id=st1',
    );
  });

  it('gives an Admin the student profile', async () => {
    show();

    expect(await screen.findByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/students/view?id=st1',
    );
  });

  it('says why the roll could not be read, and reads it again', async () => {
    api.roster.mockRejectedValueOnce(refused(403, 'NOT_ASSIGNED'));
    show();

    expect(await banner('errorAttendanceNotAssigned')).toBeInTheDocument();
    await userEvent.click(button('retry'));
    expect(await screen.findByRole('group', { name: 'Asha Rao' })).toBeInTheDocument();
  });

  it('says there is nothing to mark without a section', async () => {
    api.sections.mockResolvedValue([twoClasses[2]]);
    show();

    expect(await screen.findByText(inEnglish('attendanceNoSectionsTitle'))).toBeInTheDocument();
  });

  it('says why the classes could not be read', async () => {
    api.sections.mockRejectedValueOnce(ApiError.network(null));
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('group', { name: 'Asha Rao' })).toBeInTheDocument();
  });

  it('is not for a parent', async () => {
    signedIn.roleCode = 5;
    show();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.sections).not.toHaveBeenCalled();
  });
});

describe('marks not yet sent', () => {
  const follow = (name: string, init?: MouseEventInit) =>
    fireEvent.click(screen.getByRole('link', { name }), init);
  /** Leaves the page and comes back to it, as Back from a student's page does. */
  async function back(client: QueryClient, unmount: () => void) {
    unmount();
    // The roll is dropped a moment after the page goes.
    await new Promise((resolve) => setTimeout(resolve, 0));
    show(client);
    await screen.findByRole('group', { name: 'Asha Rao' });
  }
  let client: QueryClient;
  let unmount: () => void;

  async function markBina() {
    ({ client, unmount } = open());
    await press('Bina Rao', 'attendanceMarkAbsent');
  }

  it('are there again after a student’s page, and only once', async () => {
    await markBina();
    follow('Asha Rao');

    await back(client, unmount);

    expect(summary(2, 3)).toBeInTheDocument();
    expect(api.roster).toHaveBeenCalledTimes(2);
  });

  it('are not kept for a name opened beside the page', async () => {
    await markBina();
    follow('Asha Rao', { ctrlKey: true });

    await back(client, unmount);

    expect(summary(3, 3)).toBeInTheDocument();
  });

  it('are dropped when the roll says something else by then', async () => {
    await markBina();
    follow('Asha Rao');

    // A register was taken meanwhile, with another student Late: Bina's mark is not laid over it.
    held = taken({
      students: [student(1, 'Asha'), student(2, 'Bina'), student(3, 'Chetan', { attendanceStatus: 3 })],
    });
    await back(client, unmount);

    expect(summary(2, 3)).toBeInTheDocument();
    expect(button('attendanceSaveCorrections')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('what a failure leaves', () => {
  it('keeps the keyboard on the page when the roll cannot be read after a send, and on Try again', async () => {
    api.submit.mockImplementation(async () => {
      api.roster.mockRejectedValue(ApiError.network(null));
      return { rosterCount: 3 };
    });
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });

    await userEvent.click(button('attendanceSubmit'));

    await screen.findByRole('button', { name: inEnglish('retry') });
    await keptFocus();
    await userEvent.click(button('retry'));
    await waitFor(() => expect(api.roster).toHaveBeenCalledTimes(3));
    await screen.findByRole('button', { name: inEnglish('retry') });
    await keptFocus();
  });

  it.each([
    // A section that was removed: its roll is no longer answered either.
    [404, 'NOT_FOUND', () => api.roster.mockRejectedValue(refused(404, 'NOT_FOUND'))],
    // A section that was closed: the server still answers its roll, as one that cannot be marked.
    [422, 'REFERENCE_INACTIVE', () => (held = roll({ canMark: false }))],
  ])('reads the sections again when one has closed (%i %s), and says so', async (status, code, after) => {
    api.sections.mockResolvedValue(twoClasses);
    show();
    await screen.findByLabelText(inEnglish('studentClass'));
    await choose('studentClass', 'Class 5');
    await choose('studentSection', 'B');
    await screen.findByRole('group', { name: 'Asha Rao' });

    api.sections.mockResolvedValue([
      { ...twoClasses[0]!, sections: [{ id: 's5a', displayName: 'A' }] },
      twoClasses[1]!,
    ]);
    api.submit.mockImplementation(async () => {
      after();
      throw refused(status, code);
    });
    await userEvent.click(button('attendanceSubmit'));

    expect(await banner('errorAttendanceNotFound')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Asha Rao' })).not.toBeInTheDocument();
    // Nothing takes its place by itself: the one section left in the chosen class is not opened.
    expect(screen.getByLabelText(inEnglish('studentSection'))).toHaveValue('');
    expect(screen.getByText(inEnglish('attendancePickTitle'))).toBeInTheDocument();
    await keptFocus();

    held = roll();
    api.roster.mockImplementation(async () => structuredClone(held));
    await choose('studentSection', 'A');
    expect(await screen.findByRole('group', { name: 'Asha Rao' })).toBeInTheDocument();
    expect(screen.queryByText(inEnglish('errorAttendanceNotFound'))).not.toBeInTheDocument();
    expect(window.location.search).toBe('?section=s5a');
  });

  it('names a section that is not listed, and offers the others', async () => {
    window.history.replaceState(null, '', '/school/attendance?section=old');
    show();

    expect(await banner('errorAttendanceNotFound')).toBeInTheDocument();
    expect(api.roster).not.toHaveBeenCalled();
  });

  it('keeps a refusal out of the bar of actions, which stays low', async () => {
    api.submit.mockRejectedValue(ApiError.network(null));
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });

    await userEvent.click(button('attendanceSubmit'));

    const refusal = await banner('errorNetwork');
    expect(button('attendanceSubmit').closest('.sticky')).not.toContainElement(refusal as HTMLElement);
  });

  it.each([
    [404, 'NOT_FOUND', 'errorAttendanceNotFound'],
    [422, 'CURRENT_YEAR_REQUIRED', 'errorAttendanceNoYear'],
    [422, 'DATE_IN_FUTURE', 'errorAttendanceFuture'],
    [422, 'DATE_OUTSIDE_CURRENT_YEAR', 'errorAttendanceOutsideYear'],
    [422, 'DATE_IS_HOLIDAY', 'errorAttendanceHoliday'],
    [422, 'REFERENCE_INACTIVE', 'errorReferenceInactive'],
  ] as const)('words a refused roll (%i %s)', async (status, code, words) => {
    api.roster.mockRejectedValue(refused(status, code));
    show();

    expect(await banner(words)).toBeInTheDocument();
  });

  it.each([
    [422, 'STUDENT_NOT_IN_SECTION', 'errorAttendanceNotInSection'],
    [409, 'VERSION_CONFLICT', 'errorAttendanceVersion'],
  ] as const)('reads the roll again after %i %s', async (status, code, words) => {
    held = taken();
    api.correct.mockRejectedValue(refused(status, code));
    show();

    await press('Asha Rao', 'attendanceMarkLate');
    await userEvent.click(button('attendanceSaveCorrections'));

    expect(await banner(words)).toBeInTheDocument();
    await waitFor(() => expect(api.roster).toHaveBeenCalledTimes(2));
  });

  it('keeps the page when the sections cannot be read again', async () => {
    const client = show();
    await press('Bina Rao', 'attendanceMarkAbsent');

    api.sections.mockRejectedValue(ApiError.network(null));
    await client.refetchQueries({ queryKey: ['school', 'attendance', 'sections'] });

    expect(api.sections).toHaveBeenCalledTimes(2);
    expect(summary(2, 3)).toBeInTheDocument();
  });

  it('gives way when the Institution is no longer theirs', async () => {
    api.sections.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();

    expect(await screen.findByText(inEnglish('errorInstitutionNotFound'))).toBeInTheDocument();
    await waitFor(() => expect(institutions.list).toHaveBeenCalledTimes(2));
  });
});

describe('what is read again', () => {
  it('is the roll of each day that is chosen, also one seen before', async () => {
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });
    const before = addDays(today, -1);

    fireEvent.change(dateField(), { target: { value: before } });
    await waitFor(() => expect(api.roster).toHaveBeenLastCalledWith('s5a', before));
    await screen.findByRole('group', { name: 'Asha Rao' });
    fireEvent.change(dateField(), { target: { value: today } });

    await waitFor(() => expect(api.roster).toHaveBeenCalledTimes(3));
    expect(api.roster).toHaveBeenLastCalledWith('s5a', today);
  });

  it('is the sections of each Institution', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });

    await userEvent.selectOptions(screen.getByLabelText(inEnglish('institutionTitle')), 'i2');

    await waitFor(() => expect(api.sections).toHaveBeenLastCalledWith('i2'));
    expect(api.sections).toHaveBeenCalledTimes(2);
  });

  it('starts on today, with nothing chosen for it by the address of another Institution', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    api.sections.mockImplementation(async (institution: string) =>
      institution === 'i1'
        ? oneSection
        : [{ classId: 'c9', className: 'Class 9', sections: [{ id: 's9z', displayName: 'Z' }] }],
    );
    const before = addDays(today, -3);
    nextSearch.kept = `?section=s5a&date=${before}`;
    window.history.replaceState(null, '', `/school/attendance${nextSearch.kept}`);
    show();
    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(dateField()).toHaveValue(before);

    await userEvent.selectOptions(screen.getByLabelText(inEnglish('institutionTitle')), 'i2');

    await waitFor(() => expect(api.roster).toHaveBeenLastCalledWith('s9z', today));
    expect(dateField()).toHaveValue(today);
    expect(screen.queryByText(inEnglish('errorAttendanceNotFound'))).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('keeps nothing of the address after the Institution on screen left the list', async () => {
    institutions.list.mockResolvedValueOnce([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    institutions.list.mockResolvedValue([{ id: 'i2', name: 'Sri Vidya College' }]);
    const before = addDays(today, -3);
    nextSearch.kept = `?date=${before}`;
    window.history.replaceState(null, '', `/school/attendance${nextSearch.kept}`);
    const client = show();
    await screen.findByRole('group', { name: 'Asha Rao' });

    await act(() => client.invalidateQueries());
    await screen.findByText(inEnglish('errorInstitutionNotFound'));
    await userEvent.selectOptions(screen.getByLabelText(inEnglish('institutionTitle')), 'i2');

    await screen.findByRole('group', { name: 'Asha Rao' });
    expect(dateField()).toHaveValue(today);
  });

  it('is what Home says of the registers, after a send', async () => {
    api.submit.mockResolvedValue({ rosterCount: 3 });
    const client = show();
    const home = ['school', 'home', 'i1'];
    client.setQueryData(home, {});
    await screen.findByRole('group', { name: 'Asha Rao' });

    await userEvent.click(button('attendanceSubmit'));

    await waitFor(() => expect(client.getQueryState(home)?.isInvalidated).toBe(true));
  });

  it.each([
    ['four', 'late', false],
    ['five', 'later', true],
  ])('takes a reason of %s letters for a void: %s', async (_, reason, taken_) => {
    held = taken();
    api.voidRegister.mockResolvedValue(undefined);
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('attendanceVoid') }));
    await userEvent.type(screen.getByRole('textbox'), reason);
    await userEvent.click(button('attendanceVoidConfirm'));

    if (taken_) await waitFor(() => expect(api.voidRegister).toHaveBeenCalledWith('r1', 4, reason));
    else expect(screen.getByText(inEnglish('attendanceVoidReasonShort'))).toBeInTheDocument();
    expect(api.voidRegister).toHaveBeenCalledTimes(taken_ ? 1 : 0);
  });
});
