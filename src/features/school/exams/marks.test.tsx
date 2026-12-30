import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cloneElement, type ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createMarksApi } from './marks-api';
import { MarksScreen } from './marks-screen';
import { MarksVerifyScreen } from './marks-verify-screen';
import { MyPapersScreen } from './my-papers-screen';
import { isChanged } from './marks';
import type { MarksLine, MarksSheet, MyPaper, SheetStudent, SheetSummary } from './types';

const examsApi = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./exams-api', async (original) => ({ ...(await original<object>()), examsApi }));
const papersApi = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./exam-papers-api', async (original) => ({
  ...(await original<object>()),
  examPapersApi: papersApi,
}));
const api = vi.hoisted(() => ({
  myPapers: vi.fn(),
  sheet: vi.fn(),
  save: vi.fn(),
  submit: vi.fn(),
  sheets: vi.fn(),
  lock: vi.fn(),
  cancel: vi.fn(),
  unlock: vi.fn(),
}));
vi.mock('./marks-api', async (original) => ({ ...(await original<object>()), marksApi: api }));
const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/** 2 an Owner, 3 an Institution Admin, 4 a Teacher, 5 a parent. */
const signedIn = vi.hoisted(() => ({ roleCode: 4 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { ...signedIn, societyId: 's1' } }, person: { id: 'me' } },
  }),
}));

const myPaper = (overrides: Partial<MyPaper> = {}): MyPaper => ({
  id: 'p1',
  examId: 'x1',
  sectionId: 's5a',
  sectionName: 'A',
  className: 'Class 5',
  subject: { id: 'sub1', name: 'Mathematics' },
  examDate: '2026-09-07',
  startTime: '10:00',
  endTime: '12:00',
  roomName: 'Hall 1',
  maxMarks: 50,
  passingMarks: 18,
  subjectTeacher: { id: 'staff1', displayName: 'Meera Nair' },
  invigilator: null,
  version: 3,
  exam: { id: 'x1', name: 'Term 1' },
  duties: ['subjectTeacher'],
  ...overrides,
});

const student = (number: number, first: string): SheetStudent => ({
  studentEnrolmentId: `e${number}`,
  studentId: `st${number}`,
  rollNumber: String(number),
  firstName: first,
  lastName: 'Rao',
  photoFileId: null,
});
const ROSTER = [student(1, 'Asha'), student(2, 'Bina'), student(3, 'Chetan')];

const line = (number: number, marks: number | null, remarks: string | null = null): MarksLine => ({
  studentEnrolmentId: `e${number}`,
  isAbsent: marks === null,
  obtainedMarks: marks,
  remarks,
});

const PAPER = { id: 'p1', examId: 'x1', sectionId: 's5a', maxMarks: 50, passingMarks: 18 };

const sheetAt = (
  sheetStatus: number | null,
  version = 1,
  lines: MarksLine[] = [],
  lockedBy: string | null = null,
): MarksSheet => ({
  sheet:
    sheetStatus === null
      ? null
      : {
          id: 'm1',
          version,
          sheetStatus,
          lockedBy: lockedBy ? { displayName: lockedBy } : null,
        },
  paper: PAPER,
  roster: ROSTER,
  lines,
});

const refused = (status: number, code: string, fields: string[] = [], details = {}) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    fields.map((field) => ({ field, code, message: 'refused' })),
    details,
  );

/** What the server holds of the sheet, which a test changes as a write would. */
let held: MarksSheet;

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 4;
  held = sheetAt(null);
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  api.myPapers.mockResolvedValue([myPaper()]);
  api.sheet.mockImplementation(async () => structuredClone(held));
  api.save.mockImplementation(async (_paper: string, lines: MarksLine[], version?: number) => {
    const status = held.sheet?.sheetStatus ?? 1;
    held = sheetAt(status, (version ?? 0) + 1, lines);
    return structuredClone(held);
  });
  api.submit.mockImplementation(async (_sheet: string, version: number) => {
    held = sheetAt(2, version + 1, held.lines);
    return structuredClone(held);
  });
  examsApi.list.mockResolvedValue([{ id: 'x1', name: 'Term 1' }]);
  papersApi.list.mockResolvedValue([myPaper()]);
});

function draw(page: ReactElement, client?: QueryClient) {
  const queries =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
    });
  const tree = () => (
    <QueryClientProvider client={queries}>
      <ToastProvider>
        <WordsProvider>{cloneElement(page)}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
  const { unmount, rerender } = render(tree());
  /** As a change of the address draws the page again. */
  return { client: queries, unmount, again: () => rerender(tree()) };
}

const ADDRESS = 'institution=i1&exam=x1&paper=p1';

const goTo = (address: string) =>
  window.history.replaceState(null, '', `/school/exam-schedule/marks?${address}`);

function open(client?: QueryClient, address = ADDRESS) {
  goTo(address);
  return draw(<MarksScreen />, client);
}

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const noButton = (name: Word) => screen.queryByRole('button', { name: inEnglish(name) });
/** A student's marks box, told apart by the name it is described by. */
const box = (name: string) =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: inEnglish('marksFieldLabel'),
    description: new RegExp(name),
  });
const absent = (name: string) =>
  screen.getByRole<HTMLInputElement>('checkbox', {
    name: inEnglish('marksAbsent'),
    description: new RegExp(name),
  });
const roll = () => screen.findByRole('link', { name: 'Asha Rao' });
const type = async (name: string, marks: string) => {
  await userEvent.clear(box(name));
  await userEvent.type(box(name), marks);
};
const fillAll = async () => {
  await type('Asha', '40');
  await type('Bina', '37.5');
  await userEvent.click(absent('Chetan'));
};
/** The banner over the buttons; the toasts have a live region of their own. */
const banner = (text: string) => screen.getByText(text).closest('[role="alert"]');
const keptFocus = () => waitFor(() => expect(document.body).not.toHaveFocus());
/** Both presses before the button can show that it is busy. */
const pressTwice = (control: HTMLElement) =>
  act(() => {
    control.click();
    control.click();
  });
describe('the calls', () => {
  it('go where the API design has them', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createMarksApi({ data } as unknown as ApiClient);

    await calls.myPapers('i1');
    await calls.sheet('p/1');
    await calls.save('p1', [line(1, 40)], undefined);
    await calls.submit('m1', 4);
    await calls.sheets('i1', 2);
    await calls.lock('m/1', 5);
    await calls.cancel('m1', 5, 'Wrong paper');
    await calls.unlock('m1', 6, 'A mark was wrong');

    expect(data.mock.calls).toEqual([
      ['exam-papers', { query: { institutionId: 'i1', mine: true } }],
      ['exam-papers/p%2F1/marks-sheet'],
      ['exam-papers/p1/marks-sheet', { method: 'PUT', body: { version: undefined, lines: [line(1, 40)] } }],
      ['marks-sheets/m1/submit', { method: 'POST', body: { version: 4 } }],
      ['marks-sheets', { query: { institutionId: 'i1', status: 2 } }],
      ['marks-sheets/m%2F1/lock', { method: 'POST', body: { version: 5 } }],
      ['marks-sheets/m1/cancel', { method: 'POST', body: { version: 5, reason: 'Wrong paper' } }],
      ['marks-sheets/m1/unlock', { method: 'POST', body: { version: 6, reason: 'A mark was wrong' } }],
    ]);
  });
});

describe('a row is changed', () => {
  const row = (marks: string, isAbsent = false) => ({ marks, isAbsent });

  it.each([
    ['an Absent ticked over a blank row', row('', true), row(''), true],
    ['a box emptied of a 0', row(''), row('0'), true],
    ['a 0 typed in an empty box', row('0'), row(''), true],
    ['the same number written another way', row('040'), row('40'), false],
  ])('for %s: %#', (_name, entry, held, changed) => {
    expect(isChanged(entry, held)).toBe(changed);
  });
});

describe('a teacher’s papers', () => {
  it('are listed by day, with what the teacher does on each', async () => {
    api.myPapers.mockResolvedValue([
      myPaper(),
      myPaper({
        id: 'p2',
        subject: { id: 'sub2', name: 'Science' },
        examDate: '2026-09-08',
        roomName: null,
        duties: ['invigilator'],
      }),
    ]);
    draw(<MyPapersScreen />);

    const first = await screen.findByRole('region', { name: /Monday, 07-09-2026/ });
    expect(within(first).getByRole('heading', { name: 'Mathematics' })).toBeInTheDocument();
    expect(first).toHaveTextContent('Exam: Term 1');
    expect(first).toHaveTextContent('Class 5 · A');
    expect(first).toHaveTextContent('10:00 to 12:00');
    expect(first).toHaveTextContent('Room: Hall 1');
    expect(within(first).getByText(inEnglish('paperDutyMarks'))).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: inEnglish('paperMarksEnter') })).toHaveAttribute(
      'href',
      '/school/exam-schedule/marks?institution=i1&exam=x1&paper=p1',
    );
    // One who only invigilates has no marks to enter.
    const second = screen.getByRole('region', { name: /Tuesday, 08-09-2026/ });
    expect(within(second).getByText(inEnglish('paperDutyInvigilate'))).toBeInTheDocument();
    expect(within(second).queryByRole('link')).not.toBeInTheDocument();
    expect(second).not.toHaveTextContent('Room:');
    expect(api.myPapers).toHaveBeenCalledWith('i1');
  });

  it('are said to be none when there are none', async () => {
    api.myPapers.mockResolvedValue([]);
    draw(<MyPapersScreen />);

    expect(await screen.findByText(inEnglish('myPapersEmptyTitle'))).toBeInTheDocument();
  });

  it('say that there is no staff record, and can be read again', async () => {
    api.myPapers.mockRejectedValueOnce(refused(404, 'NOT_FOUND'));
    draw(<MyPapersScreen />);

    expect(await screen.findByText(inEnglish('errorMyPapersNotFound'))).toBeInTheDocument();
    await userEvent.click(button('retry'));

    await screen.findByRole('heading', { name: 'Mathematics' });
    await keptFocus();
  });

  it('say which paper each way to the marks is for', async () => {
    draw(<MyPapersScreen />);

    expect(
      await screen.findByRole('link', { name: inEnglish('paperMarksEnter') }),
    ).toHaveAccessibleDescription('Mathematics');
  });

  it('let go of an Institution that is not found', async () => {
    api.myPapers.mockRejectedValue(refused(404, 'NOT_FOUND'));
    draw(<MyPapersScreen />);

    await screen.findByText(inEnglish('errorMyPapersNotFound'));
    await waitFor(() => expect(institutions.list).toHaveBeenCalledTimes(2));
  });

  it('stay, and say so, when they cannot be read again', async () => {
    const { client } = draw(<MyPapersScreen />);
    await screen.findByRole('heading', { name: 'Mathematics' });
    api.myPapers.mockRejectedValue(ApiError.network(null));

    await act(() => client.invalidateQueries());

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mathematics' })).toBeInTheDocument();
  });

  it('never shows one Institution’s papers under another', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    api.myPapers.mockImplementation((institution: string) =>
      institution === 'i1' ? Promise.resolve([myPaper()]) : new Promise(() => {}),
    );
    draw(<MyPapersScreen />);
    await screen.findByRole('heading', { name: 'Mathematics' });

    await userEvent.selectOptions(screen.getByRole('combobox'), 'i2');

    expect(screen.queryByRole('heading', { name: 'Mathematics' })).not.toBeInTheDocument();
  });

  it('are a teacher’s page', () => {
    signedIn.roleCode = 3;
    draw(<MyPapersScreen />);

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.myPapers).not.toHaveBeenCalled();
  });
});

describe('a marks sheet', () => {
  it('shows the paper and its roll, not started', async () => {
    open();
    await roll();

    expect(await screen.findByText(/Mathematics, Term 1 · Class 5 · A/)).toBeInTheDocument();
    expect(screen.getByText(inEnglish('paperMarks', { max: 50, passing: 18 }))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksStatusNotStarted'))).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect(box('Asha')).toHaveValue('');
    expect(box('Asha')).toHaveAccessibleDescription(/out of 50/);
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/my-students/view?id=st1',
    );
    expect(button('marksSubmit')).toBeInTheDocument();
    expect(button('marksSaveDraft')).toBeInTheDocument();
  });

  it('names this exam and this paper among the others', async () => {
    examsApi.list.mockResolvedValue([
      { id: 'x0', name: 'Unit test 1' },
      { id: 'x1', name: 'Term 1' },
    ]);
    papersApi.list.mockResolvedValue([
      myPaper({ id: 'p0', subject: { id: 'sub2', name: 'Science' } }),
      myPaper(),
    ]);
    open();

    expect(await screen.findByText(/^Mathematics, Term 1 · Class 5 · A$/)).toBeInTheDocument();
  });

  it('never shows one paper’s sheet under another', async () => {
    api.sheet.mockImplementation((paper: string) =>
      paper === 'p1' ? Promise.resolve(structuredClone(held)) : new Promise(() => {}),
    );
    const page = open();
    await roll();

    goTo('institution=i1&exam=x1&paper=p2');
    page.again();

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('takes a number with two decimals and nothing else', async () => {
    open();
    await roll();

    await userEvent.type(box('Asha'), '-a4b0,.5.55');

    expect(box('Asha')).toHaveValue('40.55');
  });

  it('goes down the boxes with Enter, past a student who is Absent, and on to the buttons', async () => {
    open();
    await roll();
    await userEvent.click(absent('Bina'));

    await userEvent.type(box('Asha'), '40{Enter}');
    expect(box('Chetan')).toHaveFocus();
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(box('Asha')).toHaveFocus();
    // What was there is selected, to be typed over.
    await userEvent.keyboard('45');
    expect(box('Asha')).toHaveValue('45');
    await userEvent.keyboard('{Enter}{Enter}');
    // The save, never Submit: a press too many tells no one that the marks are ready.
    expect(button('marksSaveDraft')).toHaveFocus();
  });

  it('brings what the keyboard reaches in the roll into sight', async () => {
    const shown = vi.spyOn(Element.prototype, 'scrollIntoView');
    open();
    await roll();
    await userEvent.type(box('Asha'), '40');
    shown.mockClear();

    await userEvent.keyboard('{Enter}');

    expect(shown.mock.contexts).toEqual([box('Bina')]);
    expect(shown).toHaveBeenCalledWith({ block: 'nearest' });
    shown.mockRestore();
  });

  it('goes nowhere for a key held down, nor before the first box', async () => {
    open();
    await roll();
    box('Asha').focus();

    fireEvent.keyDown(box('Asha'), { key: 'Enter', repeat: true });
    expect(box('Asha')).toHaveFocus();
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(box('Asha')).toHaveFocus();
  });

  it('takes marks up to the most the paper is marked out of, of four digits too', async () => {
    held = { ...sheetAt(null), paper: { ...PAPER, maxMarks: 1000 } };
    open();
    await roll();
    await type('Asha', '1000');

    await userEvent.click(button('marksSaveDraft'));

    await waitFor(() => expect(api.save).toHaveBeenCalledWith('p1', [line(1, 1000)], undefined));
  });

  it('goes through the boxes and ticks with Tab', async () => {
    open();
    await roll();
    box('Asha').focus();

    await userEvent.tab();
    expect(absent('Asha')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Bina Rao' })).toHaveFocus();
    await userEvent.tab();
    expect(box('Bina')).toHaveFocus();
  });

  it('clears the marks of a student ticked Absent, and takes none until the tick is off', async () => {
    open();
    await roll();
    await type('Asha', '40');

    await userEvent.click(absent('Asha'));

    expect(box('Asha')).toHaveValue('');
    expect(box('Asha')).toBeDisabled();
    await userEvent.click(absent('Asha'));
    expect(box('Asha')).toBeEnabled();
    expect(box('Asha')).toHaveValue('');
  });

  it('saves a Draft of the students marked so far, and the next save names its version', async () => {
    open();
    await roll();
    await type('Asha', '040.50');
    await userEvent.click(absent('Chetan'));

    await userEvent.click(button('marksSaveDraft'));

    expect(await screen.findByText(inEnglish('marksSaved'))).toBeInTheDocument();
    expect(api.save).toHaveBeenLastCalledWith('p1', [line(1, 40.5), line(3, null)], undefined);
    expect(screen.getByText(inEnglish('marksStatusDraft'))).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('40.5');
    expect(absent('Chetan')).toBeChecked();
    expect(api.submit).not.toHaveBeenCalled();

    await type('Bina', '30');
    await userEvent.click(button('marksSaveDraft'));

    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save).toHaveBeenLastCalledWith('p1', [line(1, 40.5), line(2, 30), line(3, null)], 1);
    // Read once: the answers of the saves are what is shown.
    expect(api.sheet).toHaveBeenCalledTimes(1);
  });

  it('sends back a remark already on a line', async () => {
    held = sheetAt(1, 4, [line(1, 40, 'Well done'), line(2, null, 'Unwell')]);
    open();
    await roll();
    expect(box('Asha')).toHaveValue('40');
    await type('Asha', '41');
    await userEvent.click(absent('Bina'));
    await type('Bina', '20');

    await userEvent.click(button('marksSaveDraft'));

    await waitFor(() => expect(api.save).toHaveBeenCalled());
    expect(api.save).toHaveBeenLastCalledWith('p1', [line(1, 41, 'Well done'), line(2, 20, 'Unwell')], 4);
  });

  it('submits only once every student has marks or is Absent', async () => {
    open();
    await roll();
    await type('Bina', '30');

    await userEvent.click(button('marksSubmit'));

    expect(banner(inEnglish('errorMarksIncomplete', { count: 2 }))).toBeInTheDocument();
    expect(box('Asha')).toHaveAccessibleDescription(new RegExp(inEnglish('errorMarksFieldRequired')));
    expect(box('Asha')).toHaveFocus();
    expect(box('Bina')).toBeValid();
    expect(box('Chetan')).toBeInvalid();
    expect(api.save).not.toHaveBeenCalled();
  });

  it('sums up blank and wrong marks together as marks to check', async () => {
    open();
    await roll();
    await type('Asha', '51');

    await userEvent.click(button('marksSubmit'));

    expect(banner(inEnglish('webMarksCheckAbove', { count: 3 }))).toBeInTheDocument();
  });

  it('says which marks are wrong, under each, and sends nothing', async () => {
    open();
    await roll();
    await type('Asha', '51');
    await type('Bina', '.');
    await userEvent.click(absent('Chetan'));

    await userEvent.click(button('marksSaveDraft'));

    expect(box('Asha')).toHaveAccessibleDescription(/Above the most this paper is marked out of \(50\)/);
    expect(box('Bina')).toHaveAccessibleDescription(new RegExp(inEnglish('errorNumberInvalid')));
    expect(box('Asha')).toHaveFocus();
    expect(banner(inEnglish('webMarksCheckAbove', { count: 2 }))).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();

    // What is said under a student goes when their row is changed.
    await type('Asha', '50');
    expect(box('Asha')).toBeValid();
    expect(box('Bina')).toBeInvalid();
  });

  it('asks for a mark or an Absent before it saves nothing', async () => {
    open();
    await roll();

    await userEvent.click(button('marksSaveDraft'));

    expect(banner(inEnglish('errorMarksNone'))).toBeInTheDocument();
    // Found on the page: there is no code of the server's to quote.
    expect(screen.queryByText('MARKS_NONE')).not.toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
  });

  it('submits the version that the save before it answered', async () => {
    held = sheetAt(1, 4, [line(1, 10), line(2, 20), line(3, 30)]);
    open();
    await roll();

    await userEvent.click(button('marksSubmit'));

    await waitFor(() => expect(api.submit).toHaveBeenCalledWith('m1', 5));
  });

  it('shows on the button that was pressed that it is busy', async () => {
    api.save.mockReturnValue(new Promise(() => {}));
    open();
    await roll();
    await fillAll();

    await userEvent.click(button('marksSubmit'));

    expect(button('marksSubmit')).toHaveAttribute('aria-busy', 'true');
    expect(button('marksSaveDraft')).not.toHaveAttribute('aria-busy');
  });

  it('shows on Save draft that it is busy, and not on Submit', async () => {
    api.save.mockReturnValue(new Promise(() => {}));
    open();
    await roll();
    await type('Asha', '25');

    await userEvent.click(button('marksSaveDraft'));

    expect(button('marksSaveDraft')).toHaveAttribute('aria-busy', 'true');
    expect(button('marksSubmit')).not.toHaveAttribute('aria-busy');
  });

  it('saves and then submits, after which only changes can be saved', async () => {
    open();
    await roll();
    await fillAll();

    await userEvent.click(button('marksSubmit'));

    expect(await screen.findByText(inEnglish('marksSubmitted'))).toBeInTheDocument();
    expect(api.save).toHaveBeenCalledWith('p1', [line(1, 40), line(2, 37.5), line(3, null)], undefined);
    expect(api.submit).toHaveBeenCalledWith('m1', 1);
    expect(screen.getByText(inEnglish('marksStatusSubmitted'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksSubmittedNote'))).toBeInTheDocument();
    expect(noButton('marksSubmit')).not.toBeInTheDocument();
    expect(noButton('marksSaveDraft')).not.toBeInTheDocument();
    await keptFocus();

    // Past the last box is the save of the changes.
    box('Bina').focus();
    await userEvent.keyboard('{Enter}');
    expect(button('marksSaveChanges')).toHaveFocus();

    // A correction leaves nobody without marks.
    await userEvent.clear(box('Asha'));
    await userEvent.click(button('marksSaveChanges'));
    expect(box('Asha')).toHaveAccessibleDescription(new RegExp(inEnglish('errorMarksFieldRequired')));
    expect(api.save).toHaveBeenCalledTimes(1);
    await type('Asha', '42');
    await userEvent.click(button('marksSaveChanges'));
    await waitFor(() => expect(api.save).toHaveBeenCalledTimes(2));
    expect(api.save).toHaveBeenLastCalledWith('p1', [line(1, 42), line(2, 37.5), line(3, null)], 2);
    expect(api.submit).toHaveBeenCalledTimes(1);
  });

  it('keeps what a save put in when the submit after it is refused', async () => {
    api.submit.mockRejectedValueOnce(ApiError.network(null));
    open();
    await roll();
    await fillAll();

    await userEvent.click(button('marksSubmit'));

    expect(await screen.findByText(inEnglish('marksStatusDraft'))).toBeInTheDocument();
    expect(screen.getByText('NETWORK_ERROR')).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('40');
    await userEvent.click(button('marksSubmit'));
    expect(await screen.findByText(inEnglish('marksSubmitted'))).toBeInTheDocument();
    expect(api.save).toHaveBeenLastCalledWith('p1', [line(1, 40), line(2, 37.5), line(3, null)], 1);
  });

  it('says under a student what the server found wrong with a line, by its place in what was sent', async () => {
    api.save.mockRejectedValueOnce(refused(422, 'MARKS_ABOVE_MAX', ['lines[1].obtainedMarks']));
    open();
    await roll();
    await type('Bina', '45');
    await type('Chetan', '48');

    await userEvent.click(button('marksSaveDraft'));

    await waitFor(() => expect(box('Chetan')).toBeInvalid());
    expect(box('Chetan')).toHaveAccessibleDescription(new RegExp(inEnglish('errorMarksAboveMax')));
    expect(box('Bina')).toBeValid();
    expect(banner(inEnglish('webMarksCheckAbove', { count: 1 }))).toBeInTheDocument();
  });

  it('reads the paper’s new maximum when a mark is refused as above it, keeping what was typed', async () => {
    api.save.mockRejectedValueOnce(refused(422, 'MARKS_ABOVE_MAX', ['lines[0].obtainedMarks']));
    open();
    await roll();
    await type('Asha', '40');
    await userEvent.click(button('marksSaveDraft'));
    await waitFor(() => expect(box('Asha')).toBeInvalid());
    // Not the maximum on screen, which is no longer the paper's.
    expect(box('Asha')).toHaveAccessibleDescription(new RegExp(inEnglish('errorMarksAboveMax')));
    held = { ...held, paper: { ...PAPER, maxMarks: 30 } };

    await userEvent.click(button('marksReload'));

    await waitFor(() => expect(box('Asha')).toHaveAccessibleDescription(/out of 30/));
    expect(box('Asha')).toBeValid();
    expect(box('Asha')).toHaveValue('40');
  });

  it('reads the roll again when a student has left it, keeping what was typed for the others', async () => {
    api.save.mockRejectedValueOnce(refused(422, 'STUDENT_NOT_IN_SECTION', ['lines[1].studentEnrolmentId']));
    open();
    await roll();
    await type('Asha', '40');
    await type('Bina', '30');
    await userEvent.click(button('marksSaveDraft'));
    await waitFor(() => expect(box('Bina')).toBeInvalid());
    held = { ...held, roster: ROSTER.filter((one) => one.firstName !== 'Bina') };

    await userEvent.click(button('marksReload'));

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Bina Rao' })).not.toBeInTheDocument());
    expect(box('Asha')).toHaveValue('40');
  });

  it('says why a submit was refused when no student is named', async () => {
    api.submit.mockRejectedValueOnce(refused(422, 'MARKS_ABOVE_MAX'));
    open();
    await roll();
    await fillAll();

    await userEvent.click(button('marksSubmit'));

    expect(await screen.findByText(inEnglish('errorMarksAboveMax'))).toBeInTheDocument();
  });

  it('says under a student who is no longer in the section', async () => {
    api.save.mockRejectedValueOnce(refused(422, 'STUDENT_NOT_IN_SECTION', ['lines[0].studentEnrolmentId']));
    open();
    await roll();
    await type('Asha', '25');

    await userEvent.click(button('marksSaveDraft'));

    await waitFor(() =>
      expect(box('Asha')).toHaveAccessibleDescription(new RegExp(inEnglish('errorMarksFieldNotInSection'))),
    );
  });

  it('waits while the sheet is read again', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    api.save.mockRejectedValueOnce(refused(409, 'VERSION_CONFLICT'));
    open();
    await roll();
    await type('Asha', '25');
    await userEvent.click(button('marksSaveDraft'));
    await screen.findByText('VERSION_CONFLICT');
    api.sheet.mockReturnValue(new Promise(() => {}));

    await userEvent.click(button('marksReload'));

    expect(box('Asha')).toHaveAttribute('readonly');
    await userEvent.click(button('marksSaveDraft'));
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('keeps the keyboard on the page once a sheet that could not be read is', async () => {
    api.sheet.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));

    await roll();
    await keptFocus();
  });

  it.each([
    [409, 'VERSION_CONFLICT', inEnglish('errorVersionConflict'), {}],
    [409, 'SHEET_NOT_EDITABLE', inEnglish('errorMarksNotEditable'), {}],
    [409, 'INVALID_STATE', inEnglish('errorMarksStateChanged'), {}],
    [422, 'MARKS_INCOMPLETE', inEnglish('errorMarksIncomplete', { count: 1 }), { missing: 1 }],
  ])('offers to read the sheet again after %i %s', async (status, code, message, details) => {
    held = sheetAt(1, 2, [line(1, 10)]);
    api.save.mockRejectedValueOnce(refused(status, code, [], details));
    open();
    await roll();
    await type('Asha', '25');
    await userEvent.click(button('marksSaveDraft'));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('25');
    // Another has changed the sheet meanwhile.
    held = sheetAt(2, 3, [line(1, 11), line(2, 12), line(3, 13)]);
    await userEvent.click(button('marksReload'));

    await waitFor(() => expect(box('Asha')).toHaveValue('11'));
    expect(screen.queryByText(code)).not.toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksStatusSubmitted'))).toBeInTheDocument();
    await keptFocus();
  });

  it('keeps what was typed when reading the sheet again fails', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    api.save.mockRejectedValueOnce(refused(409, 'VERSION_CONFLICT'));
    open();
    await roll();
    await type('Asha', '25');
    await userEvent.click(button('marksSaveDraft'));
    await screen.findByText('VERSION_CONFLICT');
    api.sheet.mockRejectedValue(ApiError.network(null));

    await userEvent.click(button('marksReload'));

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('25');
    await keptFocus();
  });

  it('offers no reading again after a refusal that reading would not change', async () => {
    api.save.mockRejectedValueOnce(ApiError.network(null));
    open();
    await roll();
    await type('Asha', '25');

    await userEvent.click(button('marksSaveDraft'));

    await screen.findByText('NETWORK_ERROR');
    expect(noButton('marksReload')).not.toBeInTheDocument();
  });

  it('shows a Locked sheet with who verified it, and nothing to change', async () => {
    held = sheetAt(3, 5, [line(1, 40), line(2, 30), line(3, null)], 'Suresh Rao');
    open();
    await roll();

    expect(screen.getByText(inEnglish('marksStatusLocked'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksVerifiedBy', { name: 'Suresh Rao' }))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksLockedNote'))).toBeInTheDocument();
    expect(box('Asha')).toBeDisabled();
    expect(absent('Chetan')).toBeDisabled();
    expect(noButton('marksSaveChanges')).not.toBeInTheDocument();
    expect(noButton('marksSubmit')).not.toBeInTheDocument();
  });

  it('saves once for a double press, and waits while it is on its way', async () => {
    let answer: (sheet: MarksSheet) => void = () => {};
    api.save.mockImplementation(() => new Promise<MarksSheet>((resolve) => (answer = resolve)));
    open();
    await roll();
    await type('Asha', '25');

    await pressTwice(button('marksSaveDraft'));

    expect(api.save).toHaveBeenCalledTimes(1);
    expect(button('marksSubmit')).toHaveAttribute('aria-disabled', 'true');
    expect(box('Asha')).toHaveAttribute('readonly');
    await userEvent.click(absent('Asha'));
    expect(absent('Asha')).not.toBeChecked();
    expect(box('Asha')).toHaveValue('25');

    await act(async () => answer(sheetAt(1, 1, [line(1, 25)])));

    expect(await screen.findByText(inEnglish('marksSaved'))).toBeInTheDocument();
    expect(box('Asha')).not.toHaveAttribute('readonly');
  });

  it('keeps what was typed while the person is at a student’s page, unless the sheet has changed', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    const first = open();
    await roll();
    await type('Asha', '25');
    fireEvent.click(screen.getByRole('link', { name: 'Asha Rao' }));
    first.unmount();
    // The sheet is dropped a moment after the page goes.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const second = open(first.client);
    await roll();
    expect(box('Asha')).toHaveValue('25');
    fireEvent.click(screen.getByRole('link', { name: 'Asha Rao' }));
    second.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    held = sheetAt(1, 3, [line(1, 12)]);

    open(first.client);
    await roll();
    expect(box('Asha')).toHaveValue('12');
  });

  /** Types over a stored 10 and goes to the student's page, which leaves this one. */
  const typeAndLeave = async (client?: QueryClient) => {
    const page = open(client);
    await roll();
    await type('Asha', '25');
    fireEvent.click(screen.getByRole('link', { name: 'Asha Rao' }));
    page.unmount();
    // The sheet is dropped a moment after the page goes.
    await new Promise((resolve) => setTimeout(resolve, 0));
    return page.client;
  };

  it('does not put typed marks back over another sheet of the same version', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    const client = await typeAndLeave();
    held = { ...held, sheet: { ...held.sheet!, id: 'm2' } };

    open(client);
    await roll();

    expect(box('Asha')).toHaveValue('10');
  });

  it('puts typed marks back over a roll that someone has since joined', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    const client = await typeAndLeave();
    held = { ...held, roster: [...ROSTER, student(4, 'Divya')] };

    open(client);
    await roll();

    expect(box('Asha')).toHaveValue('25');
    expect(box('Divya')).toHaveValue('');
  });

  it('puts typed marks back once, however long the person was away', async () => {
    held = sheetAt(1, 2, [line(1, 10)]);
    // A client that would drop at once what nothing is showing.
    const client = await typeAndLeave(
      new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }),
    );

    const back = open(client);
    await roll();
    expect(box('Asha')).toHaveValue('25');

    // Left by another way, what was typed is gone, as anywhere.
    back.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    open(client);
    await roll();
    expect(box('Asha')).toHaveValue('10');
  });

  it('is read again on a return, also after a save that answered once the page was left', async () => {
    let answer: (sheet: MarksSheet) => void = () => {};
    api.save.mockImplementation(() => new Promise<MarksSheet>((resolve) => (answer = resolve)));
    const first = open();
    await roll();
    await type('Asha', '25');
    await userEvent.click(button('marksSaveDraft'));
    first.unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await act(async () => answer(sheetAt(1, 1, [line(1, 25)])));
    // Changed by another since.
    held = sheetAt(1, 2, [line(1, 31)]);

    open(first.client);

    await waitFor(() => expect(box('Asha')).toHaveValue('31'));
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'errorMarksNotAssigned'],
    [404, 'NOT_FOUND', 'errorMarksPaperNotFound'],
  ] as const)('says why a sheet cannot be read: %i %s', async (status, code, key) => {
    api.sheet.mockRejectedValue(refused(status, code));
    open();

    expect(await screen.findByText(inEnglish(key))).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(button('retry')).toBeInTheDocument();
  });

  it('takes the sheet away when reading it again says it is no longer the teacher’s', async () => {
    api.save.mockRejectedValueOnce(refused(409, 'VERSION_CONFLICT'));
    open();
    await roll();
    await type('Asha', '25');
    await userEvent.click(button('marksSaveDraft'));
    await screen.findByText('VERSION_CONFLICT');
    api.sheet.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));

    await userEvent.click(button('marksReload'));

    expect(await screen.findByText(inEnglish('errorMarksNotAssigned'))).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('says that no student is on the roll', async () => {
    held = { ...sheetAt(null), roster: [] };
    open();

    expect(await screen.findByText(inEnglish('marksEmptyTitle'))).toBeInTheDocument();
  });

  it('is not opened without its paper', () => {
    open(undefined, 'institution=i1&exam=x1');

    expect(screen.getByText(inEnglish('errorMarksPaperNotFound'))).toBeInTheDocument();
    expect(api.sheet).not.toHaveBeenCalled();
  });

  it('is for the school’s staff alone', () => {
    signedIn.roleCode = 5;
    open();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.sheet).not.toHaveBeenCalled();
  });

  it('leads a teacher back to their papers, wherever the address says the sheet was opened', async () => {
    open(undefined, `${ADDRESS}&year=y1`);
    await roll();

    const trail = within(screen.getByRole('navigation', { name: inEnglish('webBreadcrumb') }));
    expect(trail.getAllByRole('link')).toHaveLength(1);
    expect(trail.getByRole('link', { name: inEnglish('examsTitle') })).toHaveAttribute(
      'href',
      '/school/exam-schedule',
    );
  });

  it('has the lists of sheets read again after a save', async () => {
    const { client } = open();
    await roll();
    client.setQueryData(['school', 'marks-sheets', 'i1', 2], []);

    await type('Asha', '40');
    await userEvent.click(button('marksSaveDraft'));

    await screen.findByText(inEnglish('marksSaved'));
    expect(client.getQueryState(['school', 'marks-sheets', 'i1', 2])?.isInvalidated).toBe(true);
  });

  it('says that marks of a year gone by cannot be changed', async () => {
    api.save.mockRejectedValue(refused(409, 'CURRENT_YEAR_REQUIRED'));
    open();
    await roll();
    await type('Asha', '40');

    await userEvent.click(button('marksSaveDraft'));

    expect(await screen.findByText(inEnglish('errorCurrentYearRequired'))).toBeInTheDocument();
  });

  it('gives a teacher nothing of an admin’s', async () => {
    held = sheetAt(2, 3, FULL);
    open();
    await roll();

    for (const name of ['marksLock', 'marksCancelSheet', 'marksUnlock'] as const) {
      expect(noButton(name)).not.toBeInTheDocument();
    }
  });
});

const FULL = [line(1, 40), line(2, 30), line(3, null)];

describe('checking a sheet', () => {
  const ADMIN = 3;
  const OWNER = 2;

  beforeEach(() => {
    signedIn.roleCode = ADMIN;
    held = sheetAt(2, 3, FULL);
    api.lock.mockImplementation(async () => (held = sheetAt(3, 4, FULL, 'Priya Sharma')));
    api.cancel.mockImplementation(async () => sheetAt(4, 4, FULL));
    api.unlock.mockImplementation(async () => (held = sheetAt(2, 6, FULL)));
  });

  const dialog = () => within(screen.getByRole('dialog'));
  const inDialog = (name: Word) => dialog().getByRole('button', { name: inEnglish(name) });
  const reason = (name: Word) => dialog().getByRole('textbox', { name: inEnglish(name) });
  const noDialog = () => expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const crumb = (name: Word) =>
    within(screen.getByRole('navigation', { name: inEnglish('webBreadcrumb') })).getByRole('link', {
      name: inEnglish(name),
    });

  it('leads back to the sheets to verify, and to a student’s profile', async () => {
    open();
    await roll();

    expect(crumb('marksVerifyTitle')).toHaveAttribute('href', '/school/marks-verify');
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/students/view?id=st1',
    );
    expect(examsApi.list).toHaveBeenCalledWith('i1', undefined);
  });

  it('leads back to the datesheet it was opened from, and names the exam of that year', async () => {
    open(undefined, `${ADDRESS}&year=y1`);
    await roll();

    expect(crumb('examsTitle')).toHaveAttribute('href', '/school/exams?year=y1');
    expect(crumb('datesheetTitle')).toHaveAttribute(
      'href',
      '/school/exams/datesheet?institution=i1&year=y1&exam=x1',
    );
    expect(examsApi.list).toHaveBeenCalledWith('i1', 'y1');
    expect(await screen.findByText(/^Mathematics, Term 1/)).toBeInTheDocument();
  });

  it('asks, then verifies and locks', async () => {
    open();
    await roll();

    await userEvent.click(button('marksLock'));
    expect(dialog().getByText(inEnglish('marksLockMessage'))).toBeInTheDocument();
    expect(api.lock).not.toHaveBeenCalled();
    await userEvent.click(inDialog('marksLock'));

    expect(await screen.findByText(inEnglish('marksLockedDone'))).toBeInTheDocument();
    expect(api.lock).toHaveBeenCalledExactlyOnceWith('m1', 3);
    noDialog();
    expect(screen.getByText(inEnglish('marksStatusLocked'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('marksVerifiedBy', { name: 'Priya Sharma' }))).toBeInTheDocument();
    expect(box('Asha')).toBeDisabled();
    // Only the Owner unlocks.
    expect(noButton('marksUnlock')).not.toBeInTheDocument();
    expect(noButton('marksCancelSheet')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('has the lock as the main button, over saving', async () => {
    open();
    await roll();

    expect(button('marksLock')).toHaveClass('bg-primary');
    expect(button('marksSaveChanges')).not.toHaveClass('bg-primary');
  });

  it('holds the lock back while a change is not saved', async () => {
    open();
    await roll();

    // Typed as it is held, which changes nothing.
    await type('Asha', '040.0');
    expect(button('marksLock')).not.toHaveAttribute('aria-disabled');
    await type('Asha', '41');
    expect(button('marksLock')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(inEnglish('marksSaveBeforeLock'))).toBeInTheDocument();
    await userEvent.click(button('marksLock'));
    noDialog();

    await userEvent.click(button('marksSaveChanges'));
    await waitFor(() => expect(button('marksLock')).not.toHaveAttribute('aria-disabled'));
    expect(screen.queryByText(inEnglish('marksSaveBeforeLock'))).not.toBeInTheDocument();
  });

  it('counts a tick as a change', async () => {
    open();
    await roll();

    await userEvent.click(absent('Asha'));

    expect(button('marksLock')).toHaveAttribute('aria-disabled', 'true');
  });

  it('puts Enter on the save, not on the lock', async () => {
    open();
    await roll();

    box('Bina').focus();
    await userEvent.keyboard('{Enter}');

    expect(button('marksSaveChanges')).toHaveFocus();
  });

  it('locks nothing once the question is closed', async () => {
    open();
    await roll();

    await userEvent.click(button('marksLock'));
    await userEvent.click(inDialog('cancel'));

    noDialog();
    expect(api.lock).not.toHaveBeenCalled();
  });

  it('takes no other press while a step is on its way', async () => {
    api.lock.mockReturnValue(new Promise(() => {}));
    open();
    await roll();
    await userEvent.click(button('marksLock'));

    await userEvent.click(inDialog('marksLock'));

    await waitFor(() => expect(button('marksSaveChanges')).toHaveAttribute('aria-disabled', 'true'));
    expect(button('marksCancelSheet')).toHaveAttribute('aria-disabled', 'true');
  });

  it('asks about nothing while a save is on its way', async () => {
    api.save.mockReturnValue(new Promise(() => {}));
    open();
    await roll();
    await userEvent.click(button('marksSaveChanges'));
    await waitFor(() => expect(button('marksSaveChanges')).toHaveAttribute('aria-busy', 'true'));

    await userEvent.click(button('marksCancelSheet'));

    noDialog();
  });

  // Safari gives a button that is clicked no hold of the keyboard, so the closing question has none to give back.
  it('keeps the keyboard on the page when a refusal closes a question that was clicked open', async () => {
    api.lock.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    open();
    await roll();
    fireEvent.click(button('marksLock'));

    await userEvent.click(inDialog('marksLock'));

    await screen.findByText(inEnglish('errorVersionConflict'));
    await keptFocus();
  });

  it('says to save first only where nothing else is said', async () => {
    api.save.mockRejectedValue(ApiError.network(null));
    open();
    await roll();
    await type('Asha', '41');
    expect(screen.getByText(inEnglish('marksSaveBeforeLock'))).toBeInTheDocument();

    await userEvent.click(button('marksSaveChanges'));

    await screen.findByText('NETWORK_ERROR');
    expect(screen.queryByText(inEnglish('marksSaveBeforeLock'))).not.toBeInTheDocument();
  });

  it('locks once for a double press', async () => {
    api.lock.mockReturnValue(new Promise(() => {}));
    open();
    await roll();
    await userEvent.click(button('marksLock'));

    await pressTwice(inDialog('marksLock'));

    expect(api.lock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['VERSION_CONFLICT', 'errorVersionConflict', true],
    ['INVALID_STATE', 'errorMarksStateChanged', true],
    ['RESULT_PUBLISHED', 'errorMarksResultPublished', false],
  ] as const)('closes the question and says %s with the sheet', async (code, words, readable) => {
    api.lock.mockRejectedValue(refused(409, code));
    open();
    await roll();
    await userEvent.click(button('marksLock'));

    await userEvent.click(inDialog('marksLock'));

    expect(await screen.findByText(inEnglish(words))).toBeInTheDocument();
    noDialog();
    expect(noButton('marksReload') !== null).toBe(readable);
    await keptFocus();

    // Gone once another change is made.
    await userEvent.click(button('marksSaveChanges'));
    await waitFor(() => expect(screen.queryByText(inEnglish(words))).not.toBeInTheDocument());
  });

  it('keeps a refusal that reading would not change in the question, to be tried again', async () => {
    api.lock.mockRejectedValueOnce(ApiError.network(null));
    open();
    await roll();
    await userEvent.click(button('marksLock'));
    await userEvent.click(inDialog('marksLock'));

    expect(await dialog().findByText('NETWORK_ERROR')).toBeInTheDocument();
    // Said once, where it can be answered.
    expect(screen.getAllByText('NETWORK_ERROR')).toHaveLength(1);
    await userEvent.click(inDialog('marksLock'));

    expect(await screen.findByText(inEnglish('marksLockedDone'))).toBeInTheDocument();
  });

  it('forgets what a closed question was refused', async () => {
    api.lock.mockRejectedValueOnce(ApiError.network(null));
    open();
    await roll();
    await userEvent.click(button('marksLock'));
    await userEvent.click(inDialog('marksLock'));
    await dialog().findByText('NETWORK_ERROR');

    await userEvent.click(inDialog('cancel'));
    await userEvent.click(button('marksLock'));

    expect(dialog().queryByText('NETWORK_ERROR')).not.toBeInTheDocument();
  });

  it('cancels the sheet with why, and leaves the paper with none', async () => {
    open();
    await roll();

    await userEvent.click(button('marksCancelSheet'));
    await userEvent.click(inDialog('marksCancelConfirm'));
    expect(reason('marksCancelReason')).toHaveAccessibleDescription(inEnglish('marksCancelReasonShort'));
    expect(api.cancel).not.toHaveBeenCalled();
    await userEvent.type(reason('marksCancelReason'), '  Wrong paper  ');
    await userEvent.click(inDialog('marksCancelConfirm'));

    expect(await screen.findByText(inEnglish('marksCancelledDone'))).toBeInTheDocument();
    expect(api.cancel).toHaveBeenCalledExactlyOnceWith('m1', 3, 'Wrong paper');
    noDialog();
    expect(screen.getByText(inEnglish('marksStatusNotStarted'))).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('');
    expect(noButton('marksCancelSheet')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('leaves the boxes blank when a sheet made on this visit is cancelled', async () => {
    held = sheetAt(null);
    api.cancel.mockImplementation(async () => sheetAt(4, 2, FULL));
    open();
    await roll();
    await fillAll();
    await userEvent.click(button('marksSaveDraft'));
    await waitFor(() => expect(button('marksCancelSheet')).toBeInTheDocument());

    await userEvent.click(button('marksCancelSheet'));
    await userEvent.type(reason('marksCancelReason'), 'Wrong paper');
    await userEvent.click(inDialog('marksCancelConfirm'));

    expect(await screen.findByText(inEnglish('marksStatusNotStarted'))).toBeInTheDocument();
    expect(box('Asha')).toHaveValue('');
    expect(box('Bina')).toHaveValue('');
    expect(absent('Chetan')).not.toBeChecked();
  });

  it('keeps the sheet on "Keep sheet"', async () => {
    open();
    await roll();

    await userEvent.click(button('marksCancelSheet'));
    await userEvent.click(inDialog('marksKeep'));

    noDialog();
    expect(api.cancel).not.toHaveBeenCalled();
  });

  it('offers a Draft to be cancelled, and not to be locked', async () => {
    held = sheetAt(1, 2, FULL);
    open();
    await roll();

    expect(button('marksCancelSheet')).toBeInTheDocument();
    expect(noButton('marksLock')).not.toBeInTheDocument();
  });

  it('offers nothing to cancel before there is a sheet', async () => {
    held = sheetAt(null);
    open();
    await roll();

    expect(noButton('marksCancelSheet')).not.toBeInTheDocument();
  });

  it('lets the Owner unlock a locked sheet with why', async () => {
    signedIn.roleCode = OWNER;
    held = sheetAt(3, 5, FULL, 'Suresh Rao');
    open();
    await roll();

    await userEvent.click(button('marksUnlock'));
    // Not a removal, so not in the colour of one.
    expect(inDialog('marksUnlockConfirm')).toHaveClass('bg-primary');
    await userEvent.click(inDialog('marksUnlockConfirm'));
    expect(reason('marksUnlockReason')).toHaveAccessibleDescription(inEnglish('marksUnlockReasonShort'));
    await userEvent.type(reason('marksUnlockReason'), 'A mark was wrong');
    expect(screen.queryByText(inEnglish('marksUnlockReasonShort'))).not.toBeInTheDocument();
    await userEvent.click(inDialog('marksUnlockConfirm'));

    expect(await screen.findByText(inEnglish('marksUnlockedDone'))).toBeInTheDocument();
    expect(api.unlock).toHaveBeenCalledExactlyOnceWith('m1', 5, 'A mark was wrong');
    noDialog();
    expect(screen.getByText(inEnglish('marksStatusSubmitted'))).toBeInTheDocument();
    expect(box('Asha')).toBeEnabled();
    await keptFocus();
  });

  it('takes down what was said of an earlier save when a step is asked about', async () => {
    api.save.mockRejectedValueOnce(ApiError.network(null));
    open();
    await roll();
    await type('Asha', '41');
    await userEvent.click(button('marksSaveChanges'));
    await screen.findByText('NETWORK_ERROR');

    await userEvent.click(button('marksCancelSheet'));
    await userEvent.click(inDialog('marksKeep'));

    expect(screen.queryByText('NETWORK_ERROR')).not.toBeInTheDocument();
  });

  it('reads the sheets to check again after a step', async () => {
    const { client } = open();
    await roll();
    client.setQueryData(['school', 'marks-sheets', 'i1', 2], []);

    await userEvent.click(button('marksLock'));
    await userEvent.click(inDialog('marksLock'));

    await screen.findByText(inEnglish('marksLockedDone'));
    expect(client.getQueryState(['school', 'marks-sheets', 'i1', 2])?.isInvalidated).toBe(true);
  });
});

const summary = (overrides: Partial<SheetSummary> = {}): SheetSummary => ({
  id: 'm1',
  institutionId: 'i1',
  sheetStatus: 2,
  exam: { id: 'x1', name: 'Term 1' },
  paper: {
    id: 'p1',
    subject: { id: 'sub1', name: 'Mathematics' },
    sectionName: 'A',
    className: 'Class 5',
    examDate: '2026-09-07',
  },
  enteredBy: { displayName: 'Meera Nair' },
  submittedAt: '2026-09-09T04:30:00.000Z',
  submittedBy: { displayName: 'Meera Nair' },
  studentCount: 30,
  absentCount: 2,
  ...overrides,
});

describe('the sheets to verify', () => {
  beforeEach(() => {
    signedIn.roleCode = 3;
    api.sheets.mockResolvedValue([summary()]);
  });

  const show = (address = '') => {
    window.history.replaceState(null, '', `/school/marks-verify${address}`);
    return draw(<MarksVerifyScreen />);
  };
  const choice = () => screen.getByRole('combobox', { name: inEnglish('marksVerifyFilter') });

  it('lists the submitted sheets, each opening its marks', async () => {
    show();

    const link = await screen.findByRole('link', { name: 'Mathematics' });
    expect(link).toHaveAttribute('href', '/school/exam-schedule/marks?institution=i1&exam=x1&paper=p1');
    const card = link.closest('li')!;
    expect(card).toHaveTextContent('Exam: Term 1');
    expect(card).toHaveTextContent('Class 5 · A');
    expect(card).toHaveTextContent(inEnglish('marksVerifyPaperDay', { day: '07-09-2026' }));
    expect(card).toHaveTextContent(inEnglish('marksVerifyStudents', { count: 30, absent: 2 }));
    expect(card).toHaveTextContent(inEnglish('marksVerifyEnteredBy', { name: 'Meera Nair' }));
    expect(card).toHaveTextContent('Submitted by Meera Nair on 09-09-2026');
    expect(api.sheets).toHaveBeenCalledWith('i1', 2);
  });

  it('lists the Drafts and the Locked sheets when asked, kept in the address', async () => {
    show();
    await screen.findByRole('link', { name: 'Mathematics' });
    // A name with no time is not said to have submitted.
    api.sheets.mockResolvedValue([summary({ sheetStatus: 1, submittedAt: null, enteredBy: null })]);

    await userEvent.selectOptions(choice(), '1');

    await waitFor(() => expect(api.sheets).toHaveBeenLastCalledWith('i1', 1));
    const card = (await screen.findByRole('link', { name: 'Mathematics' })).closest('li')!;
    expect(card).not.toHaveTextContent('Submitted by');
    expect(card).not.toHaveTextContent('Entered by');
    expect(window.location.search).toBe('?status=1');
  });

  it('starts at the status the address names, and at the submitted for one it does not list', async () => {
    const first = show('?status=3');
    await screen.findByRole('link', { name: 'Mathematics' });
    expect(api.sheets).toHaveBeenLastCalledWith('i1', 3);
    first.unmount();

    api.sheets.mockClear();
    show('?status=4');
    await screen.findByRole('link', { name: 'Mathematics' });
    expect(choice()).toHaveValue('2');
    expect(api.sheets).toHaveBeenCalledExactlyOnceWith('i1', 2);
  });

  it('reads the list again each time it is opened, as others work on it too', async () => {
    const first = show();
    await screen.findByRole('link', { name: 'Mathematics' });
    first.unmount();
    api.sheets.mockResolvedValue([]);

    draw(<MarksVerifyScreen />, first.client);

    expect(await screen.findByText(inEnglish('marksVerifyEmptyTitle'))).toBeInTheDocument();
    expect(api.sheets).toHaveBeenCalledTimes(2);
  });

  it('never shows one Institution’s sheets under another', async () => {
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
    show();
    await screen.findByRole('link', { name: 'Mathematics' });
    api.sheets.mockReturnValue(new Promise(() => {}));

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: inEnglish('institutionTitle') }),
      'i2',
    );

    await waitFor(() => expect(api.sheets).toHaveBeenLastCalledWith('i2', 2));
    expect(screen.queryByRole('link', { name: 'Mathematics' })).not.toBeInTheDocument();
  });

  it('says there is none', async () => {
    api.sheets.mockResolvedValue([]);
    show();

    expect(await screen.findByText(inEnglish('marksVerifyEmptyTitle'))).toBeInTheDocument();
  });

  it('lets go of an Institution that is not found', async () => {
    api.sheets.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();

    await waitFor(() => expect(institutions.list).toHaveBeenCalledTimes(2));
  });

  it('is not for a teacher', () => {
    signedIn.roleCode = 4;
    show();

    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.sheets).not.toHaveBeenCalled();
  });
});
