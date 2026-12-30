import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createResultsApi } from './results-api';
import { ResultsScreen } from './results-screen';
import type { Exam, ResultPreview, ResultStudent, SectionResult } from './types';

const examsApi = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./exams-api', async (original) => ({ ...(await original<object>()), examsApi }));
const api = vi.hoisted(() => ({
  results: vi.fn(),
  preview: vi.fn(),
  publish: vi.fn(),
  withdraw: vi.fn(),
  saveStudentMarks: vi.fn(),
}));
vi.mock('./results-api', async (original) => ({ ...(await original<object>()), resultsApi: api }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { ...signedIn, societyId: 's1' } } } }),
}));

const exam: Exam = {
  id: 'x1',
  institutionId: 'i1',
  academicYearId: 'y2',
  name: 'Term 1',
  examType: 2,
  startDate: '2026-09-07',
  endDate: '2026-09-12',
  datesheetPublishedAt: null,
  version: 1,
};

const student = (overrides: Partial<ResultStudent> = {}): ResultStudent => ({
  studentId: 'st1',
  rollNumber: '1',
  firstName: 'Asha',
  lastName: 'Rao',
  photoFileId: null,
  totalObtained: 71.5,
  totalMax: 130,
  percentage: 55,
  gradeName: 'B',
  isPassed: true,
  marks: [
    { examPaperId: 'p1', isAbsent: false, obtainedMarks: 71.5 },
    { examPaperId: 'p2', isAbsent: true, obtainedMarks: null },
  ],
  ...overrides,
});
const unmarked = student({
  studentId: 'st2',
  rollNumber: '2',
  firstName: 'Bala',
  lastName: null,
  totalObtained: 0,
  totalMax: 0,
  percentage: null,
  gradeName: null,
  isPassed: null,
  marks: [],
});

const paper = (id: string, name: string, maxMarks: number, sheetStatus: number | null) => ({
  id,
  subject: { id: `sub-${id}`, name },
  maxMarks,
  sheetStatus,
});

const LOCKED_PAPERS = [paper('p1', 'Mathematics', 80, 3), paper('p2', 'Science', 50, 3)];
const PUBLICATION = { id: 'pub1', publishedAt: '2026-10-01T04:30:00.000Z' };

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

/** What the server holds, which a test changes as a write would. */
let result: SectionResult;
let preview: ResultPreview;

const ready = () => {
  result = { papers: LOCKED_PAPERS, students: [student(), unmarked] };
  preview = { ...preview, blockers: [] };
};

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  result = {
    papers: [paper('p1', 'Mathematics', 80, 2), paper('p2', 'Science', 50, null)],
    students: [student(), unmarked],
  };
  preview = {
    totalStudents: 1,
    passedStudents: 1,
    classAveragePercentage: 55,
    publication: null,
    blockers: [
      {
        code: 'SHEETS_NOT_LOCKED',
        papers: [
          { examPaperId: 'p1', subject: { id: 'sub-p1', name: 'Mathematics' }, sheetStatus: 2 },
          { examPaperId: 'p2', subject: { id: 'sub-p2', name: 'Science' }, sheetStatus: null },
        ],
      },
      { code: 'NO_GRADE_BANDS' },
    ],
  };
  examsApi.list.mockResolvedValue([exam]);
  api.results.mockImplementation(async () => result);
  api.preview.mockImplementation(async () => preview);
  api.publish.mockImplementation(async () => {
    preview = { ...preview, publication: PUBLICATION, blockers: [{ code: 'ALREADY_PUBLISHED' }] };
  });
  api.withdraw.mockImplementation(async () => {
    preview = { ...preview, publication: null, blockers: [] };
  });
  api.saveStudentMarks.mockResolvedValue({});
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
  sections.list.mockResolvedValue([
    { id: 's5a', displayName: 'A' },
    { id: 's5b', displayName: 'B' },
  ]);
});

const ADDRESS = 'institution=i1&year=y2&exam=x1';
const IN_SECTION = `${ADDRESS}&section=s5a`;

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });

function show(address = IN_SECTION) {
  window.history.replaceState(null, '', `/school/exams/results?${address}`);
  const client = newClient();
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <ResultsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const noButton = (name: Word) => screen.queryByRole('button', { name: inEnglish(name) });
const summary = (passed: number, total: number) => inEnglish('resultsSummary', { passed, total });
const shown = () => screen.findByText(summary(1, 1));
const rowOf = (name: string) => screen.getByRole('link', { name }).closest('li')!;
const dialog = () => within(screen.getByRole('dialog'));
const inDialog = (name: Word) => dialog().getByRole('button', { name: inEnglish(name) });
const keptFocus = () => waitFor(() => expect(document.body).not.toHaveFocus());
/** Both presses before the button can show that it is busy. */
const pressTwice = (control: HTMLElement) =>
  act(() => {
    control.click();
    control.click();
  });
const sectionPicker = () => screen.getByRole('combobox', { name: inEnglish('datesheetFilterSection') });

const openMarks = async (name = 'Asha Rao') => {
  show();
  await shown();
  await userEvent.click(within(rowOf(name)).getByRole('button', { name: inEnglish('studentMarksEdit') }));
};
const boxes = () =>
  dialog().getAllByRole<HTMLInputElement>('textbox', { name: inEnglish('marksFieldLabel') });
const ticks = () => dialog().getAllByRole<HTMLInputElement>('checkbox', { name: inEnglish('marksAbsent') });
const saveMarks = () => userEvent.click(inDialog('studentMarksSave'));
const retype = async (box: HTMLElement, text: string) => {
  await userEvent.clear(box);
  if (text) await userEvent.type(box, text);
};

describe('the results of an exam', () => {
  it('asks for a section before any result is read', async () => {
    show(ADDRESS);
    expect(await screen.findByText(inEnglish('resultsChooseTitle'))).toBeInTheDocument();
    await waitFor(() => expect(sectionPicker()).toHaveValue(''));
    expect(api.results).not.toHaveBeenCalled();

    await userEvent.selectOptions(sectionPicker(), 's5a');
    await shown();
    expect(api.results).toHaveBeenCalledWith('x1', 's5a');
    expect(api.preview).toHaveBeenCalledWith('x1', 's5a');
    expect(window.location.search).toContain('section=s5a');
    expect(screen.queryByText(inEnglish('resultsChooseTitle'))).not.toBeInTheDocument();
  });

  it('asks again for a section the address names that the school does not have', async () => {
    show(`${ADDRESS}&section=gone`);
    expect(await screen.findByText(inEnglish('resultsChooseTitle'))).toBeInTheDocument();
    expect(sectionPicker()).toHaveValue('');
  });

  it('says what each student’s marks come to', async () => {
    show();
    await shown();
    expect(screen.getByText(inEnglish('resultsAverage', { percentage: 55 }))).toBeInTheDocument();
    const asha = within(rowOf('Asha Rao'));
    expect(
      asha.getByText(inEnglish('resultsStudentMarks', { obtained: 71.5, total: 130, percentage: 55 })),
    ).toBeInTheDocument();
    expect(asha.getByText(inEnglish('resultsGrade', { grade: 'B' }))).toBeInTheDocument();
    expect(asha.getByText(inEnglish('resultsPassed'))).toBeInTheDocument();
    expect(asha.getByRole('link')).toHaveAttribute('href', '/school/students/view?id=st1');
    expect(within(rowOf('Bala')).getByText(inEnglish('resultsNoMarks'))).toBeInTheDocument();
  });

  it('rounds what is shown to two places, and says who failed', async () => {
    result = {
      ...result,
      students: [student({ totalObtained: 0.1 + 0.2, percentage: 0.23, gradeName: null, isPassed: false })],
    };
    preview = { ...preview, passedStudents: 0, classAveragePercentage: null };
    show();
    await screen.findByText(summary(0, 1));
    expect(
      screen.getByText(inEnglish('resultsStudentMarks', { obtained: 0.3, total: 130, percentage: 0.23 })),
    ).toBeInTheDocument();
    expect(screen.getByText(inEnglish('resultsFailed'))).toBeInTheDocument();
    expect(within(rowOf('Asha Rao')).queryByText(/^Grade /)).not.toBeInTheDocument();
    expect(screen.queryByText(/Class average/)).not.toBeInTheDocument();
  });

  it('says what stands in the way of publishing, and does not ask', async () => {
    show();
    await shown();
    expect(screen.getByText(inEnglish('resultsBlockerSheets'))).toBeInTheDocument();
    expect(
      screen.getByText(
        inEnglish('resultsBlockerPaper', {
          subject: 'Mathematics',
          status: inEnglish('marksStatusSubmitted'),
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        inEnglish('resultsBlockerPaper', { subject: 'Science', status: inEnglish('marksStatusNotStarted') }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(inEnglish('resultsBlockerNoGradeBands'))).toBeInTheDocument();
    expect(button('resultsPublish')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button('resultsPublish'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('publishes once it is confirmed, and then offers to withdraw', async () => {
    ready();
    show();
    await shown();
    await userEvent.click(button('resultsPublish'));
    expect(dialog().getByText(inEnglish('resultsPublishMessage'))).toBeInTheDocument();
    await pressTwice(inDialog('resultsPublish'));
    expect(await screen.findByText(inEnglish('resultsPublishedDone'))).toBeInTheDocument();
    expect(api.publish).toHaveBeenCalledExactlyOnceWith('x1', 's5a');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(inEnglish('resultsPublishedNote'))).toBeInTheDocument();
    expect(noButton('resultsPublish')).not.toBeInTheDocument();
    expect(button('resultsWithdraw')).toBeInTheDocument();
    await keptFocus();
  });

  it('leaves the result as it is when publishing is not confirmed', async () => {
    ready();
    show();
    await shown();
    await userEvent.click(button('resultsPublish'));
    await userEvent.click(inDialog('cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.publish).not.toHaveBeenCalled();
  });

  it('says why publishing was refused, in the question, and reads the section again', async () => {
    ready();
    api.publish.mockImplementation(async () => {
      preview = { ...preview, blockers: [{ code: 'NO_GRADE_BANDS' }] };
      throw refused(422, 'NO_GRADE_BANDS');
    });
    show();
    await shown();
    await userEvent.click(button('resultsPublish'));
    await userEvent.click(inDialog('resultsPublish'));
    expect(await dialog().findByText(inEnglish('errorResultsNoGradeBands'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('resultsBlockerNoGradeBands'))).toBeInTheDocument();

    // Asked again, the question starts without the old refusal.
    await userEvent.click(inDialog('cancel'));
    preview = { ...preview, blockers: [] };
    api.publish.mockReturnValue(new Promise(() => {}));
    await act(() => new Promise((done) => setTimeout(done, 0)));
    expect(button('resultsPublish')).toHaveAttribute('aria-disabled', 'true');
  });

  it('forgets a refusal when the question is asked again', async () => {
    ready();
    api.publish.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await shown();
    await userEvent.click(button('resultsPublish'));
    await userEvent.click(inDialog('resultsPublish'));
    expect(await dialog().findByRole('alert')).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    await userEvent.click(button('resultsPublish'));
    expect(dialog().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('withdraws with a reason', async () => {
    ready();
    preview = { ...preview, publication: PUBLICATION, blockers: [{ code: 'ALREADY_PUBLISHED' }] };
    show();
    await shown();
    expect(screen.getByText(/Published on 01-10-2026/)).toBeInTheDocument();
    await userEvent.click(button('resultsWithdraw'));
    await userEvent.type(dialog().getByRole('textbox'), '   ');
    await userEvent.click(inDialog('resultsWithdraw'));
    expect(dialog().getByText(inEnglish('resultsWithdrawTooShort'))).toBeInTheDocument();
    expect(api.withdraw).not.toHaveBeenCalled();

    await userEvent.type(dialog().getByRole('textbox'), 'A wrong mark ');
    await userEvent.click(inDialog('resultsWithdraw'));
    expect(await screen.findByText(inEnglish('resultsWithdrawnDone'))).toBeInTheDocument();
    expect(api.withdraw).toHaveBeenCalledExactlyOnceWith('pub1', 'A wrong mark');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('resultsPublish')).toBeInTheDocument();
    await keptFocus();
  });

  it('says that a result was already withdrawn, and keeps the reason', async () => {
    ready();
    preview = { ...preview, publication: PUBLICATION, blockers: [{ code: 'ALREADY_PUBLISHED' }] };
    api.withdraw.mockImplementation(async () => {
      preview = { ...preview, publication: null, blockers: [] };
      throw refused(409, 'INVALID_STATE');
    });
    show();
    await shown();
    await userEvent.click(button('resultsWithdraw'));
    await userEvent.type(dialog().getByRole('textbox'), 'A wrong mark');
    await userEvent.click(inDialog('resultsWithdraw'));
    expect(await dialog().findByText(inEnglish('errorResultsWithdrawn'))).toBeInTheDocument();
    expect(dialog().getByRole('textbox')).toHaveValue('A wrong mark');
  });

  it('keeps the keyboard on the page when the button that asked has given way to another', async () => {
    ready();
    api.publish.mockImplementation(async () => {
      preview = { ...preview, publication: PUBLICATION, blockers: [{ code: 'ALREADY_PUBLISHED' }] };
      throw refused(409, 'ALREADY_PUBLISHED');
    });
    show();
    await shown();
    await userEvent.click(button('resultsPublish'));
    await userEvent.click(inDialog('resultsPublish'));
    expect(await dialog().findByText(inEnglish('errorResultsAlreadyPublished'))).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    await keptFocus();

    api.withdraw.mockImplementation(async () => {
      preview = { ...preview, publication: null, blockers: [] };
      throw refused(409, 'INVALID_STATE');
    });
    await userEvent.click(button('resultsWithdraw'));
    await userEvent.type(dialog().getByRole('textbox'), 'A wrong mark');
    await userEvent.click(inDialog('resultsWithdraw'));
    expect(await dialog().findByText(inEnglish('errorResultsWithdrawn'))).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    await keptFocus();
  });

  it.each([
    ['its papers are gone', 422, 'NO_PAPERS', 'resultsNoPapersMessage'],
    ['the section is gone', 404, 'NOT_FOUND', 'errorResultsNotFound'],
  ] as const)(
    'keeps the keyboard on the page when the question goes with the list because %s',
    async (_why, status, code, said) => {
      ready();
      api.publish.mockImplementation(async () => {
        if (status === 404) api.preview.mockRejectedValue(refused(status, code));
        else result = { papers: [], students: [] };
        throw refused(status, code);
      });
      show();
      await shown();
      await userEvent.click(button('resultsPublish'));
      await userEvent.click(inDialog('resultsPublish'));
      expect(await screen.findByText(inEnglish(said))).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await keptFocus();
    },
  );

  it('says a section has no paper before an empty roll would be', async () => {
    result = { papers: [], students: [] };
    show();
    expect(await screen.findByText(inEnglish('errorResultsNoPapers'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('resultsNoPapersMessage'))).toBeInTheDocument();
    expect(noButton('resultsPublish')).not.toBeInTheDocument();
  });

  it('says that no student is placed', async () => {
    result = { ...result, students: [] };
    show();
    expect(await screen.findByText(inEnglish('resultsEmptyTitle'))).toBeInTheDocument();
  });

  it('reads both again after a failure', async () => {
    api.results.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    api.preview.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await shown();
    await keptFocus();
  });

  it('says that the exam or the section is not found', async () => {
    api.preview.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await screen.findByText(inEnglish('errorResultsNotFound'))).toBeInTheDocument();
  });

  it('keeps what was read when reading again fails, and not when the section is gone', async () => {
    const client = show();
    await shown();
    api.results.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await act(() => client.invalidateQueries());
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText(summary(1, 1))).toBeInTheDocument();

    api.results.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await act(() => client.invalidateQueries());
    expect(await screen.findByText(inEnglish('errorResultsNotFound'))).toBeInTheDocument();
    expect(screen.queryByText(summary(1, 1))).not.toBeInTheDocument();
  });

  it('offers to read the sections again when they cannot be read', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show(ADDRESS);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByText(inEnglish('resultsChooseTitle'))).toBeInTheDocument();
    expect(sectionPicker()).toBeInTheDocument();
    await keptFocus();
  });

  it('is not for a teacher', async () => {
    signedIn.roleCode = 4;
    show();
    expect(await screen.findByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.results).not.toHaveBeenCalled();
  });
});

describe('correcting one student’s marks', () => {
  it('starts from what the student holds, and leaves a Locked paper as it is', async () => {
    result = { ...result, papers: [paper('p1', 'Mathematics', 80, 3), paper('p2', 'Science', 50, 1)] };
    await openMarks();
    expect(dialog().getByText('Asha Rao')).toBeInTheDocument();
    const [maths, science] = boxes();
    expect(maths).toHaveValue('71.5');
    expect(maths).toBeDisabled();
    expect(maths).toHaveAccessibleDescription(
      new RegExp(`Mathematics.*${inEnglish('studentMarksLockedNote')}`),
    );
    expect(ticks()[0]).toBeDisabled();
    expect(science).toHaveValue('');
    expect(science).toBeDisabled();
    expect(ticks()[1]).toBeChecked();
    expect(ticks()[1]).toBeEnabled();
    expect(inDialog('studentMarksSave')).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers no correction once every paper is Locked', async () => {
    ready();
    show();
    await shown();
    expect(noButton('studentMarksEdit')).not.toBeInTheDocument();
  });

  it('sends only the marks changed, once', async () => {
    await openMarks();
    const [maths, science] = boxes();
    await userEvent.click(ticks()[1]!);
    await userEvent.type(science!, '32.25');
    // The same mark written another way is no change.
    await retype(maths!, '071.5');
    await pressTwice(inDialog('studentMarksSave'));
    expect(await screen.findByText(inEnglish('marksSaved'))).toBeInTheDocument();
    expect(api.saveStudentMarks).toHaveBeenCalledExactlyOnceWith('x1', 'st1', [
      { examPaperId: 'p2', isAbsent: false, obtainedMarks: 32.25 },
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(api.results).toHaveBeenCalledTimes(2));
  });

  it('marks a student Absent, and takes away what was typed', async () => {
    await openMarks();
    await userEvent.click(ticks()[0]!);
    expect(boxes()[0]).toHaveValue('');
    await saveMarks();
    await waitFor(() =>
      expect(api.saveStudentMarks).toHaveBeenCalledWith('x1', 'st1', [
        { examPaperId: 'p1', isAbsent: true, obtainedMarks: null },
      ]),
    );
  });

  it('sends nothing while a mark held is left blank, or one is above the most', async () => {
    await openMarks();
    const [maths, science] = boxes();
    await retype(maths!, '');
    await userEvent.click(ticks()[1]!);
    await userEvent.type(science!, '51');
    await saveMarks();
    expect(dialog().getByText(inEnglish('errorMarksFieldRequired'))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('errorMarksFieldAbove', { max: 50 }))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('webMarksCheckAbove', { count: 2 }))).toBeInTheDocument();
    expect(api.saveStudentMarks).not.toHaveBeenCalled();
    await waitFor(() => expect(maths).toHaveFocus());

    // What was said of a mark goes once it is changed.
    await userEvent.type(maths!, '7');
    expect(dialog().queryByText(inEnglish('errorMarksFieldRequired'))).not.toBeInTheDocument();
  });

  it('says a refusal of the server under the paper it names', async () => {
    api.saveStudentMarks.mockRejectedValue(refused(422, 'MARKS_ABOVE_MAX', 'marks[0].obtainedMarks'));
    await openMarks();
    await userEvent.click(ticks()[1]!);
    await userEvent.type(boxes()[1]!, '30');
    await saveMarks();
    // Without the maximum on screen, which is no longer the paper's.
    expect(await dialog().findByText(inEnglish('errorMarksAboveMax'))).toBeInTheDocument();
    expect(boxes()[1]).toHaveAttribute('aria-invalid', 'true');
    expect(boxes()[0]).not.toHaveAttribute('aria-invalid', 'true');
    expect(dialog().getByText(inEnglish('webMarksCheckAbove', { count: 1 }))).toBeInTheDocument();
    expect(boxes()[1]).toHaveValue('30');
  });

  it('says a refusal of the whole save, and shows a paper locked since', async () => {
    api.saveStudentMarks.mockImplementation(async () => {
      result = { ...result, papers: [paper('p1', 'Mathematics', 80, 3), result.papers[1]!] };
      throw refused(409, 'SHEET_NOT_EDITABLE');
    });
    await openMarks();
    await retype(boxes()[0]!, '40');
    await saveMarks();
    expect(await dialog().findByText(inEnglish('errorMarksNotEditable'))).toBeInTheDocument();
    await waitFor(() => expect(boxes()[0]).toBeDisabled());
    expect(boxes()[0]).toHaveValue('71.5');
    expect(inDialog('studentMarksSave')).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps the marks typed, and why they were refused, when the student has left the section', async () => {
    api.saveStudentMarks.mockImplementation(async () => {
      result = { ...result, students: [] };
      throw refused(422, 'STUDENT_NOT_IN_SECTION');
    });
    await openMarks();
    await retype(boxes()[0]!, '40');
    await saveMarks();

    expect(await dialog().findByText(inEnglish('errorMarksNotInSection'))).toBeInTheDocument();
    expect(await screen.findByText(inEnglish('resultsEmptyTitle'))).toBeInTheDocument();
    expect(boxes()[0]).toHaveValue('40');
    expect(dialog().getByText('Asha Rao')).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('closes when the exam or the section is gone, which the page says', async () => {
    api.saveStudentMarks.mockImplementation(async () => {
      api.results.mockRejectedValue(refused(404, 'NOT_FOUND'));
      throw refused(404, 'NOT_FOUND');
    });
    await openMarks();
    await retype(boxes()[0]!, '40');
    await saveMarks();

    expect(await screen.findByText(inEnglish('errorResultsNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('closes without saving, and starts again from what is held', async () => {
    await openMarks();
    await retype(boxes()[0]!, '40');
    await userEvent.click(inDialog('cancel'));
    await userEvent.click(
      within(rowOf('Asha Rao')).getByRole('button', { name: inEnglish('studentMarksEdit') }),
    );
    expect(boxes()[0]).toHaveValue('71.5');
    expect(api.saveStudentMarks).not.toHaveBeenCalled();
  });
});

describe('the calls of results', () => {
  it('asks the server what each step needs', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createResultsApi({ data } as unknown as ApiClient);
    const lines = [{ examPaperId: 'p1', isAbsent: true, obtainedMarks: null }];
    await calls.results('x 1', 's1');
    await calls.preview('x1', 's1');
    await calls.publish('x1', 's1');
    await calls.withdraw('pub 1', 'why');
    await calls.saveStudentMarks('x1', 'st 1', lines);
    expect(data.mock.calls).toEqual([
      ['exams/x%201/results', { query: { sectionId: 's1' } }],
      ['exams/x1/results/preview', { query: { sectionId: 's1' } }],
      ['exams/x1/publications', { method: 'POST', body: { sectionId: 's1' } }],
      ['result-publications/pub%201/withdraw', { method: 'POST', body: { reason: 'why' } }],
      ['exams/x1/students/st%201/marks', { method: 'PUT', body: { marks: lines } }],
    ]);
  });
});
