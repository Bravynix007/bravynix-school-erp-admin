import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as DateModule from '@/lib/format/date';
import type * as MeModule from '@/lib/auth/me';
import { addDays, formatSchoolDate, todayIst } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { DiaryScreen } from './diary-screen';
import type { DiaryEntry } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  subjects: vi.fn(),
  add: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('./diary-api', () => ({ diaryApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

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
const signedIn = vi.hoisted(() => ({
  roleCode: 3,
  homeInstitutionId: undefined as string | undefined,
  staffMemberId: undefined as string | undefined,
}));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { ...signedIn, societyId: 's1' } }, person: { id: 'me' } },
  }),
}));

const today = todayIst();

const entry = (overrides: Partial<DiaryEntry> = {}): DiaryEntry => ({
  id: 'd1',
  version: 2,
  sectionId: 's5a',
  subject: { id: 'sub1', name: 'Mathematics' },
  diaryDate: today,
  description: 'Fractions, page 12',
  teacher: { id: 'staff1', displayName: 'Meera Nair' },
  ...overrides,
});

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

/** What the server holds of the diary, which a test changes as a write would. */
let held: DiaryEntry[];

beforeEach(() => {
  vi.resetAllMocks();
  nextSearch.kept = undefined;
  window.history.replaceState(null, '', '/school/diary');
  window.sessionStorage.clear();
  Object.assign(signedIn, { roleCode: 3, homeInstitutionId: undefined, staffMemberId: undefined });
  held = [entry()];
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
  sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);
  api.list.mockImplementation(async (_section: string, date: string) =>
    held.filter((one) => one.diaryDate === date),
  );
  api.subjects.mockResolvedValue([
    { id: 'sub1', name: 'Mathematics' },
    { id: 'sub2', name: 'Science' },
  ]);
});

function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <DiaryScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return {
    client,
    /** Everything shown is read again, as when the person comes back to the tab. */
    reread: () => act(() => client.invalidateQueries()),
  };
}

type Word = Parameters<typeof inEnglish>[0];
/** What stands where the entries would, which a placeholder of a choice can word the same way. */
const panel = (name: Word) => screen.findByText(inEnglish(name), { selector: ':not(option)' });
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const written = () => screen.findByRole('heading', { level: 2, name: 'Mathematics' });
const dialog = () => within(screen.getByRole('dialog'));
const field = (name: Word) => dialog().getByLabelText(new RegExp(`^${inEnglish(name)}`));
const dateField = () => screen.getByLabelText<HTMLInputElement>(inEnglish('diaryDate'));
const editButton = () => screen.getByRole('button', { name: `${inEnglish('diaryEdit')}: Mathematics` });
const deleteButton = () => screen.getByRole('button', { name: `${inEnglish('diaryDelete')}: Mathematics` });
const submit = () => userEvent.click(dialog().getByRole('button', { name: inEnglish('diarySave') }));
const openAdd = async () => {
  await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));
  await dialog().findByRole('option', { name: 'Science' });
};
const openEdit = async () => {
  await written();
  await userEvent.click(editButton());
  await dialog().findByRole('option', { name: 'Science' });
};

describe('the diary after another Institution is chosen', () => {
  it('is of today, with no section or earlier date taken from the address of the one left', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    classes.list.mockImplementation(async (institutionId: string) => [
      { id: institutionId === 'i1' ? 'c5' : 'c9', displayName: 'Class 5', sectionCount: 1 },
    ]);
    sections.list.mockImplementation(async (classId: string) => [
      classId === 'c5' ? { id: 's5a', displayName: 'A' } : { id: 's9z', displayName: 'Z' },
    ]);
    // Older than the date field goes by itself, as a link to an earlier year names one.
    const old = addDays(today, -500);
    nextSearch.kept = `?section=s5a&date=${old}`;
    window.history.replaceState(null, '', `/school/diary${nextSearch.kept}`);
    show();
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('s5a', old));

    await userEvent.selectOptions(screen.getByLabelText(inEnglish('institutionTitle')), 'i2');

    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('s9z', today));
    expect(dateField()).toHaveValue(today);
    expect(dateField().min).not.toBe(old);
    expect(screen.queryByText(inEnglish('errorDiaryNotFound'))).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });
});

describe('the diary of a day', () => {
  it('shows today’s entries of the one section there is', async () => {
    show();

    expect(await written()).toBeInTheDocument();
    expect(screen.getByText('Fractions, page 12')).toBeInTheDocument();
    expect(screen.getByText(formatSchoolDate(today), { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(inEnglish('diaryBy', { teacher: 'Meera Nair' }))).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledExactlyOnceWith('s5a', today);
    expect(dateField()).toHaveValue(today);
  });

  it('names no writer for an entry without one, and says when a day has none', async () => {
    held = [entry({ teacher: null })];
    show();
    await written();
    expect(screen.queryByText(/^By:/)).not.toBeInTheDocument();

    fireEvent.change(dateField(), { target: { value: addDays(today, -1) } });

    expect(await screen.findByText(inEnglish('diaryEmptyTitle'))).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('s5a', addDays(today, -1));
  });

  it('asks for a section where there are several, and reads none before', async () => {
    classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
    sections.list.mockResolvedValue([
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ]);
    show();

    expect(await panel('diaryChooseSectionTitle')).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
    await userEvent.selectOptions(screen.getByLabelText(inEnglish('studentSection')), 's5b');

    await waitFor(() => expect(api.list).toHaveBeenCalledExactlyOnceWith('s5b', today));
  });

  it('offers the sections of the chosen class, and shows each section its own entries', async () => {
    classes.list.mockResolvedValue([
      { id: 'c5', displayName: 'Class 5', sectionCount: 2 },
      { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
    ]);
    sections.list.mockImplementation(async (classId: string) =>
      classId === 'c5'
        ? [
            { id: 's5a', displayName: 'A' },
            { id: 's5b', displayName: 'B' },
          ]
        : [{ id: 's6a', displayName: 'C' }],
    );
    show();
    await panel('diaryChooseSectionTitle');

    await userEvent.selectOptions(screen.getByLabelText(inEnglish('studentClass')), 'c5');
    const section = within(screen.getByLabelText(inEnglish('studentSection')));
    expect(section.getAllByRole('option').map((option) => option.textContent)).toEqual([
      inEnglish('sectionChooseOne'),
      'A',
      'B',
    ]);
    await userEvent.selectOptions(screen.getByLabelText(inEnglish('studentSection')), 's5a');
    await written();

    // The other section's read has not answered: nothing of the first one stands in for it.
    api.list.mockReturnValue(new Promise(() => {}));
    await userEvent.selectOptions(screen.getByLabelText(inEnglish('studentSection')), 's5b');

    expect(screen.queryByText('Fractions, page 12')).not.toBeInTheDocument();
  });

  it('offers each section’s own subjects', async () => {
    classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
    sections.list.mockResolvedValue([
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ]);
    api.subjects.mockImplementation(async (section: string) =>
      section === 's5a' ? [{ id: 'sub1', name: 'Mathematics' }] : [{ id: 'sub2', name: 'Science' }],
    );
    window.history.replaceState(null, '', '/school/diary?section=s5a');
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));
    await dialog().findByRole('option', { name: 'Mathematics' });
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));

    await userEvent.selectOptions(screen.getByLabelText(inEnglish('studentSection')), 's5b');
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));

    expect(await dialog().findByRole('option', { name: 'Science' })).toBeInTheDocument();
    expect(dialog().queryByRole('option', { name: 'Mathematics' })).not.toBeInTheDocument();
  });

  it('keeps the keyboard on the page after Try again', async () => {
    api.list.mockRejectedValueOnce(ApiError.network(null));
    show();
    await screen.findByText(inEnglish('errorNetwork'));

    await userEvent.click(button('retry'));

    await written();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('reads the Institutions again when the classes say one is gone', async () => {
    classes.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();

    expect(await screen.findByText(inEnglish('errorInstitutionNotFound'))).toBeInTheDocument();
    await waitFor(() => expect(institutions.list.mock.calls.length).toBeGreaterThan(1));
  });

  it('says when there is no class with a section', async () => {
    classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
    // A teacher is given no section of a class where they have none.
    sections.list.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    show();

    expect(await screen.findByText(inEnglish('diaryNoSectionsTitle'))).toBeInTheDocument();
  });

  it('says why the classes could not be read, and reads them again', async () => {
    classes.list.mockRejectedValueOnce(ApiError.network(null));
    show();
    await screen.findByText(inEnglish('errorNetwork'));

    await userEvent.click(button('retry'));

    expect(await written()).toBeInTheDocument();
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'errorDiaryNotAssigned'],
    [422, 'CURRENT_YEAR_REQUIRED', 'errorDiaryNoYear'],
  ] as const)('shows nothing read before once refused (%i %s)', async (status, code, words) => {
    const view = show();
    await written();

    api.list.mockRejectedValue(refused(status, code));
    await view.reread();

    expect(await screen.findByText(inEnglish(words))).toBeInTheDocument();
    expect(screen.queryByText('Fractions, page 12')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('diaryAdd') })).not.toBeInTheDocument();
  });

  it('keeps what was read when it cannot be read again', async () => {
    const view = show();
    await written();

    api.list.mockRejectedValue(ApiError.network(null));
    await view.reread();

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText('Fractions, page 12')).toBeInTheDocument();
  });

  it('looks for a section that is gone in the list again, and says so', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    window.history.replaceState(null, '', '/school/diary?section=s5a');
    classes.list.mockResolvedValueOnce([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
    classes.list.mockResolvedValue([{ id: 'c6', displayName: 'Class 6', sectionCount: 1 }]);
    sections.list.mockResolvedValueOnce([{ id: 's5a', displayName: 'A' }]);
    sections.list.mockResolvedValue([{ id: 's6a', displayName: 'C' }]);
    show();

    expect(await screen.findByText(inEnglish('errorDiaryNotFound'))).toBeInTheDocument();
    await waitFor(() => expect(sections.list).toHaveBeenCalledWith('c6'));
    expect(await panel('diaryChooseSectionTitle')).toBeInTheDocument();
    expect(institutions.list.mock.calls.length).toBeGreaterThan(1);
  });

  it('is not a page of a parent', () => {
    signedIn.roleCode = 5;
    show();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('who may write', () => {
  it('lets a teacher write at their own Institution, and change what they wrote', async () => {
    Object.assign(signedIn, { roleCode: 4, homeInstitutionId: 'i1', staffMemberId: 'staff1' });
    held = [entry(), entry({ id: 'd2', subject: { id: 'sub2', name: 'Science' } })];
    held[1]!.teacher = { id: 'staff2', displayName: 'Suresh Iyer' };
    show();
    await written();

    expect(button('diaryAdd')).toBeInTheDocument();
    expect(editButton()).toBeInTheDocument();
    expect(deleteButton()).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: `${inEnglish('diaryEdit')}: Science` }),
    ).not.toBeInTheDocument();
  });

  it('lets a teacher only read at another Institution', async () => {
    Object.assign(signedIn, { roleCode: 4, homeInstitutionId: 'i2', staffMemberId: 'staff1' });
    show();
    await written();

    expect(screen.queryByRole('button', { name: inEnglish('diaryAdd') })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mathematics/ })).not.toBeInTheDocument();
  });

  it('lets an Owner change every entry', async () => {
    signedIn.roleCode = 2;
    held = [entry({ teacher: null })];
    show();
    await written();

    expect(editButton()).toBeInTheDocument();
    expect(button('diaryAdd')).toBeInTheDocument();
  });
});

describe('adding an entry', () => {
  it('sends it once for the day on screen, says so and reads the diary again', async () => {
    held = [];
    api.add.mockImplementation(async () => {
      held = [entry()];
      return held[0];
    });
    const view = show();
    view.client.setQueryData(['school', 'home', 'i1'], {});
    await openAdd();
    expect(field('diaryDate')).toHaveValue(today);
    // The subjects arrive after the dialog has opened, and take the keyboard from Cancel.
    expect(field('diarySubject')).toHaveFocus();
    expect(field('diaryDescription')).toHaveAttribute('maxLength', '2000');

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), '  Fractions, page 12  ');
    await submit();

    expect(await screen.findByText(inEnglish('diarySaved'))).toBeInTheDocument();
    expect(api.add).toHaveBeenCalledExactlyOnceWith('s5a', {
      subjectId: 'sub1',
      diaryDate: today,
      description: 'Fractions, page 12',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await written()).toBeInTheDocument();
    // Home counts the entries still to write.
    expect(view.client.getQueryState(['school', 'home', 'i1'])!.isInvalidated).toBe(true);
    expect(button('diaryAdd')).toHaveFocus();
  });

  it('shows the day the entry was written for, with the keyboard kept', async () => {
    const before = addDays(today, -2);
    api.add.mockImplementation(async () => {
      held = [entry({ diaryDate: before })];
      return held[0];
    });
    held = [];
    show();
    await openAdd();

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    fireEvent.change(field('diaryDate'), { target: { value: before } });
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();

    expect(await written()).toBeInTheDocument();
    expect(dateField()).toHaveValue(before);
    expect(window.location.search).toBe(`?date=${before}`);
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('asks for what is missing before sending', async () => {
    show();
    await openAdd();

    await userEvent.type(field('diaryDescription'), '   ');
    await submit();

    expect(dialog().getAllByText(inEnglish('errorFieldRequired'))).toHaveLength(2);
    expect(api.add).not.toHaveBeenCalled();
  });

  it.each([
    [addDays(today, 1), 'errorDiaryFuture'],
    [addDays(today, -8), 'errorDiaryTooOld'],
    ['', 'chooseDate'],
  ] as const)('refuses the date %j before sending', async (value, words) => {
    show();
    await openAdd();

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    fireEvent.change(field('diaryDate'), { target: { value } });
    await submit();

    expect(dialog().getByText(inEnglish(words))).toBeInTheDocument();
    expect(api.add).not.toHaveBeenCalled();
  });

  it('starts on today when the day on screen is too far back to write for', async () => {
    window.history.replaceState(null, '', `/school/diary?date=${addDays(today, -8)}`);
    held = [];
    show();
    await openAdd();

    expect(field('diaryDate')).toHaveValue(today);
  });

  it.each([0, 3, 7])('starts on the day on screen, %i days back, and may write for it', async (back) => {
    const day = addDays(today, -back);
    window.history.replaceState(null, '', `/school/diary?date=${day}`);
    held = [];
    api.add.mockResolvedValue(entry({ diaryDate: day }));
    show();
    await openAdd();
    expect(field('diaryDate')).toHaveValue(day);

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();

    await waitFor(() => expect(api.add).toHaveBeenCalledOnce());
  });

  it.each([
    ['subjectId', 'diarySubject'],
    ['description', 'diaryDescription'],
  ] as const)('shows what the server says of %s at its field', async (named, name) => {
    api.add.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'refused', 'req-1', [
        { field: named, code: 'INVALID_VALUE', message: 'Not this one.' },
      ]),
    );
    show();
    await openAdd();

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();

    await waitFor(() => expect(field(name)).toHaveAccessibleDescription(/Not this one\./));
    expect(dialog().getAllByRole('alert')).toHaveLength(1);
  });

  it('cannot be typed over while it is on its way', async () => {
    api.add.mockReturnValue(new Promise(() => {}));
    show();
    await openAdd();

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();

    expect(field('diaryDescription')).toHaveAttribute('readonly');
  });

  it('says in its own words that the subjects’ section is closed, while it is still listed', async () => {
    api.subjects.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));

    expect(await dialog().findByText(inEnglish('errorDiaryNotFound'))).toBeInTheDocument();
  });

  it('looks for the section again when the subjects are refused as closed', async () => {
    classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
    sections.list.mockResolvedValue([
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ]);
    window.history.replaceState(null, '', '/school/diary?section=s5b');
    api.subjects.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show();
    await screen.findByRole('button', { name: inEnglish('diaryAdd') });
    sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));

    expect(await screen.findByText(inEnglish('errorDiaryNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    [422, 'DATE_IN_FUTURE', 'errorDiaryFuture'],
    [422, 'DATE_TOO_OLD', 'errorDiaryTooOld'],
    [403, 'NOT_ASSIGNED', 'errorDiaryNotAssignedAdd'],
    [422, 'DATE_OUTSIDE_CURRENT_YEAR', 'errorDiaryOutsideYear'],
    [422, 'REFERENCE_INACTIVE', 'errorReferenceInactive'],
  ] as const)('says why it was refused (%i %s), and keeps what was typed', async (status, code, words) => {
    api.add.mockRejectedValue(refused(status, code));
    show();
    await openAdd();

    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();

    expect(await dialog().findByText(inEnglish(words))).toBeInTheDocument();
    expect(field('diaryDescription')).toHaveValue('Fractions');
    expect(dialog().queryByRole('button', { name: inEnglish('backToList') })).not.toBeInTheDocument();
  });

  const write = async () => {
    await userEvent.selectOptions(field('diarySubject'), 'sub1');
    await userEvent.type(field('diaryDescription'), 'Fractions');
    await submit();
  };

  it('looks for the section again when a write is refused as closed', async () => {
    classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
    sections.list.mockResolvedValue([
      { id: 's5a', displayName: 'A' },
      { id: 's5b', displayName: 'B' },
    ]);
    window.history.replaceState(null, '', '/school/diary?section=s5b');
    api.add.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show();
    await openAdd();
    // The diary of a closed section is still answered: only the list of sections says it has gone.
    sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);

    await write();

    expect(await screen.findByText(inEnglish('errorDiaryNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for another subject when the chosen one was taken out of use', async () => {
    api.add.mockRejectedValue(
      new ApiError(422, 'REFERENCE_INACTIVE', 'refused', 'req-1', [
        { field: 'subjectId', code: 'REFERENCE_INACTIVE', message: 'refused' },
      ]),
    );
    show();
    await openAdd();
    api.subjects.mockResolvedValue([{ id: 'sub2', name: 'Science' }]);

    await write();

    await waitFor(() => expect(api.subjects).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(field('diarySubject')).toHaveValue(''));
    expect(dialog().queryByRole('option', { name: 'Mathematics' })).not.toBeInTheDocument();
    expect(dialog().getByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    expect(field('diaryDescription')).toHaveValue('Fractions');
  });

  it('says when there is no subject to write for', async () => {
    api.subjects.mockResolvedValue([]);
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));

    expect(await dialog().findByText(inEnglish('diaryNoSubjects'))).toBeInTheDocument();
    expect(dialog().getByRole('button', { name: inEnglish('diarySave') })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('reads the subjects again after a failure', async () => {
    api.subjects.mockRejectedValueOnce(ApiError.network(null));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));
    await dialog().findByText(inEnglish('errorNetwork'));

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('retry') }));

    expect(await dialog().findByRole('option', { name: 'Science' })).toBeInTheDocument();
    expect(field('diarySubject')).toHaveFocus();
  });

  it('keeps the keyboard in the form when Try again finds no subject', async () => {
    api.subjects.mockRejectedValueOnce(ApiError.network(null));
    api.subjects.mockResolvedValue([]);
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('diaryAdd') }));
    await dialog().findByText(inEnglish('errorNetwork'));

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('retry') }));

    await dialog().findByText(inEnglish('diaryNoSubjects'));
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement),
    );
  });
});

describe('changing an entry', () => {
  it('sends the version and only what was changed', async () => {
    api.change.mockImplementation(async () => entry({ description: 'Page 14' }));
    show();
    await openEdit();
    expect(field('diarySubject')).toHaveValue('sub1');

    await userEvent.clear(field('diaryDescription'));
    await userEvent.type(field('diaryDescription'), 'Page 14');
    await submit();

    expect(await screen.findByText(inEnglish('diarySaved'))).toBeInTheDocument();
    expect(api.change).toHaveBeenCalledExactlyOnceWith(entry(), {
      subjectId: 'sub1',
      diaryDate: today,
      description: 'Page 14',
    });
    expect(api.add).not.toHaveBeenCalled();
  });

  it('keeps an old entry’s own day', async () => {
    const old = addDays(today, -30);
    held = [entry({ diaryDate: old })];
    api.change.mockResolvedValue(held[0]);
    window.history.replaceState(null, '', `/school/diary?date=${old}`);
    show();
    await openEdit();
    expect(field('diaryDate')).toHaveValue(old);

    await submit();

    await waitFor(() => expect(api.change).toHaveBeenCalledOnce());
  });

  it('asks again for a subject that is no longer offered', async () => {
    api.subjects.mockResolvedValue([{ id: 'sub2', name: 'Science' }]);
    show();
    await openEdit();

    await submit();

    expect(dialog().getByText(inEnglish('errorFieldRequired'))).toBeInTheDocument();
    expect(api.change).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'VERSION_CONFLICT', 'errorVersionConflict'],
    [404, 'NOT_FOUND', 'errorDiaryEntryGone'],
  ] as const)('leads back to the list when it is out of date (%i %s)', async (status, code, words) => {
    api.change.mockRejectedValue(refused(status, code));
    show();
    await openEdit();
    held = [entry({ description: 'Changed elsewhere' })];

    await submit();
    expect(await dialog().findByText(inEnglish(words))).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('backToList') }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Changed elsewhere')).toBeInTheDocument();
  });

  it('says why another teacher’s entry cannot be changed', async () => {
    api.change.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    show();
    await openEdit();

    await submit();

    expect(await dialog().findByText(inEnglish('errorDiaryNotAssignedChange'))).toBeInTheDocument();
  });
});

describe('deleting an entry', () => {
  const confirm = () =>
    userEvent.click(dialog().getByRole('button', { name: inEnglish('diaryDeleteConfirm') }));

  it('does not carry a refusal over to the next entry', async () => {
    held = [entry(), entry({ id: 'd2', subject: { id: 'sub2', name: 'Science' } })];
    api.remove.mockRejectedValue(ApiError.network(null));
    show();
    await written();
    await userEvent.click(deleteButton());
    await confirm();
    await dialog().findByText(inEnglish('errorNetwork'));
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));

    await userEvent.click(screen.getByRole('button', { name: `${inEnglish('diaryDelete')}: Science` }));

    expect(dialog().queryByText(inEnglish('errorNetwork'))).not.toBeInTheDocument();
  });

  it('asks first, then deletes, says so and keeps the keyboard', async () => {
    api.remove.mockImplementation(async () => {
      held = [];
    });
    show();
    await written();

    await userEvent.click(deleteButton());
    expect(dialog().getByText(inEnglish('diaryDeleteMessage'))).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    await confirm();

    expect(await screen.findByText(inEnglish('diaryDeleted'))).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('d1');
    expect(await screen.findByText(inEnglish('diaryEmptyTitle'))).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('keeps the entry when cancelled', async () => {
    show();
    await written();

    await userEvent.click(deleteButton());
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    expect(deleteButton()).toHaveFocus();
  });

  it('says when the entry is already gone, and reads the list again', async () => {
    api.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await written();
    await userEvent.click(deleteButton());
    held = [];

    await confirm();

    expect(await dialog().findByText(inEnglish('errorDiaryEntryGone'))).toBeInTheDocument();
    expect(await screen.findByText(inEnglish('diaryEmptyTitle'))).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});
