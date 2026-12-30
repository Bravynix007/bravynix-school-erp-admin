import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { DatesheetScreen } from './datesheet-screen';
import { createExamPapersApi } from './exam-papers-api';
import type { Exam, ExamPaper } from './types';

const examsApi = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./exams-api', async (original) => ({ ...(await original<object>()), examsApi }));
const api = vi.hoisted(() => ({
  list: vi.fn(),
  add: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
  publish: vi.fn(),
}));
vi.mock('./exam-papers-api', async (original) => ({
  ...(await original<object>()),
  examPapersApi: api,
}));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));
const subjects = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../subjects/subjects-api', () => ({ subjectsApi: subjects }));
const staff = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../staff/staff-api', () => ({ staffApi: staff }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { ...signedIn, societyId: 's1' } } } }),
}));

const exam = (overrides: Partial<Exam> = {}): Exam => ({
  id: 'x1',
  institutionId: 'i1',
  academicYearId: 'y2',
  name: 'Term 1',
  examType: 2,
  startDate: '2026-09-07',
  endDate: '2026-09-12',
  datesheetPublishedAt: null,
  version: 1,
  ...overrides,
});
const PUBLISHED = exam({ datesheetPublishedAt: '2026-08-01T04:30:00.000Z' });

const paper = (overrides: Partial<ExamPaper> = {}): ExamPaper => ({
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
  maxMarks: 80,
  passingMarks: 28,
  subjectTeacher: { id: 'staff1', displayName: 'Meera Nair' },
  invigilator: { id: 'staff2', displayName: 'Suresh Rao' },
  version: 3,
  ...overrides,
});
const plain = paper({
  id: 'p2',
  subject: { id: 'sub2', name: 'Science' },
  examDate: '2026-09-08',
  roomName: null,
  subjectTeacher: null,
  invigilator: null,
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

const member = (id: string, firstName: string, lastName: string) => ({
  id,
  firstName,
  lastName,
  isBlocked: false,
});

/** What the server holds, which a test changes as a write would. */
let papers: ExamPaper[];

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  papers = [paper(), plain];
  examsApi.list.mockResolvedValue([exam()]);
  api.list.mockImplementation(async () => papers);
  api.add.mockResolvedValue(paper());
  api.change.mockResolvedValue(paper());
  api.remove.mockResolvedValue(null);
  api.publish.mockResolvedValue(PUBLISHED);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
  sections.list.mockResolvedValue([
    { id: 's5a', displayName: 'A' },
    { id: 's5b', displayName: 'B' },
  ]);
  subjects.list.mockResolvedValue([
    { id: 'sub1', name: 'Mathematics' },
    { id: 'sub2', name: 'Science' },
  ]);
  staff.list.mockResolvedValue({
    items: [member('staff1', 'Meera', 'Nair'), member('staff2', 'Suresh', 'Rao')],
    meta: { page: 1, limit: 100, totalItems: 2, totalPages: 1 },
  });
});

const ADDRESS = 'institution=i1&year=y2&exam=x1';

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });

function show(address = ADDRESS, client = newClient()) {
  window.history.replaceState(null, '', `/school/exams/datesheet?${address}`);
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <DatesheetScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const noButton = (name: Word) => screen.queryByRole('button', { name: inEnglish(name) });
const listed = () => screen.findByRole('table', { name: inEnglish('datesheetTitle') });
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const row = (subject: string) => rows().find((one) => one.textContent.includes(subject))!;
const press = (subject: string, action: Word) =>
  userEvent.click(within(row(subject)).getByRole('button', { name: inEnglish(action) }));
const dialog = () => within(screen.getByRole('dialog'));
const inDialog = (name: Word) => dialog().getByRole('button', { name: inEnglish(name) });
/** A field by its whole label: "Subject" is not "Subject teacher". */
const labelled = (label: Word) => new RegExp(`^${inEnglish(label).replace(/[()]/g, '\\$&')}(\\s*Required)?$`);
const field = (label: Word) => dialog().getByLabelText<HTMLInputElement>(labelled(label));
const noField = (label: Word) => dialog().queryByLabelText(labelled(label));
const sectionFilter = () => screen.getByRole('combobox', { name: inEnglish('datesheetFilterSection') });
const save = () => userEvent.click(inDialog('paperSave'));
const keptFocus = () => waitFor(() => expect(document.body).not.toHaveFocus());
/** Both presses before the button can show that it is busy. */
const pressTwice = (control: HTMLElement) =>
  act(() => {
    control.click();
    control.click();
  });
const openAdd = async (address?: string) => {
  show(address);
  await listed();
  await userEvent.click(button('paperAdd'));
  await dialog().findByLabelText(labelled('paperSubject'));
};
const openEdit = async (subject = 'Mathematics') => {
  show();
  await listed();
  await press(subject, 'paperEdit');
  await dialog().findByLabelText(labelled('paperRoomLabel'));
};
const set = (label: Word, value: string) => fireEvent.change(field(label), { target: { value } });
const fill = async ({ section = 's5a', date = '2026-09-09', start = '10:00', end = '12:00' } = {}) => {
  if (section) await userEvent.selectOptions(field('paperSection'), section);
  await userEvent.selectOptions(field('paperSubject'), 'sub2');
  set('paperDate', date);
  set('paperStart', start);
  set('paperEnd', end);
};

describe('the calls', () => {
  it('go where the API design has them', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createExamPapersApi({ data } as unknown as ApiClient);
    const details = {
      examDate: '2026-09-07',
      startTime: '10:00',
      endTime: '12:00',
      maxMarks: 100,
      passingMarks: 35,
      roomName: null,
      subjectTeacherStaffMemberId: null,
      invigilatorStaffMemberId: null,
    };
    await calls.list('x 1');
    await calls.add('x1', 's5a', 'sub1', details);
    await calls.change(paper(), details);
    await calls.remove('p1');
    await calls.publish('x1');
    expect(data.mock.calls).toEqual([
      ['exams/x%201/papers'],
      ['exams/x1/papers', { method: 'POST', body: { sectionId: 's5a', subjectId: 'sub1', ...details } }],
      ['exam-papers/p1', { method: 'PATCH', body: { version: 3, ...details } }],
      ['exam-papers/p1', { method: 'DELETE' }],
      ['exams/x1/datesheet/publish', { method: 'POST' }],
    ]);
  });
});

describe('the datesheet', () => {
  it('names the exam and leads back to the exams of its year', async () => {
    show();
    await listed();
    expect(screen.getByRole('heading', { level: 1, name: inEnglish('datesheetTitle') })).toBeInTheDocument();
    const line = inEnglish('datesheetExamLine', { exam: 'Term 1', start: '07-09-2026', end: '12-09-2026' });
    // The dates are kept whole in spans of their own, so the sentence is found by all an element holds.
    expect(screen.getAllByText((_, element) => element?.textContent === line)).not.toHaveLength(0);
    expect(screen.getByRole('link', { name: inEnglish('examsTitle') })).toHaveAttribute(
      'href',
      '/school/exams?year=y2',
    );
    expect(screen.queryByText(inEnglish('examDatesheetPublished'))).not.toBeInTheDocument();
    expect(examsApi.list).toHaveBeenCalledWith('i1', 'y2');
    expect(api.list).toHaveBeenCalledWith('x1');
  });

  it('shows each paper with its day, time, marks, room and staff', async () => {
    show();
    await listed();
    const maths = row('Mathematics');
    for (const text of [
      'Class 5 · A',
      inEnglish('datesheetDayDate', { day: 'Monday', date: '07-09-2026' }),
      inEnglish('timeSlotTimes', { start: '10:00', end: '12:00' }),
      inEnglish('paperMarks', { max: 80, passing: 28 }),
      inEnglish('paperRoom', { room: 'Hall 1' }),
      inEnglish('paperTeacher', { name: 'Meera Nair' }),
      inEnglish('paperInvigilator', { name: 'Suresh Rao' }),
    ]) {
      expect(maths).toHaveTextContent(text);
    }
    expect(row('Science')).not.toHaveTextContent(inEnglish('paperRoom', { room: '' }));
    expect(row('Science')).not.toHaveTextContent(inEnglish('paperTeacher', { name: '' }));
    expect(row('Science')).not.toHaveTextContent(inEnglish('paperInvigilator', { name: '' }));
  });

  it('leads to each paper’s marks', async () => {
    show();
    await listed();
    const marks = within(row('Science')).getByRole('link', { name: inEnglish('paperMarksOpen') });
    expect(marks).toHaveAttribute(
      'href',
      '/school/exam-schedule/marks?institution=i1&exam=x1&paper=p2&year=y2',
    );
    expect(marks).toHaveAccessibleDescription('Science · Class 5 · A');
  });

  it('says it is published, and offers no publishing', async () => {
    examsApi.list.mockResolvedValue([PUBLISHED]);
    show();
    await listed();
    expect(screen.getByText(inEnglish('examDatesheetPublished'))).toBeInTheDocument();
    expect(noButton('datesheetPublish')).not.toBeInTheDocument();
  });

  it('lists one section, kept in the address', async () => {
    papers = [paper(), paper({ id: 'p3', sectionId: 's5b', sectionName: 'B' })];
    show();
    await listed();
    expect(rows()).toHaveLength(2);
    await userEvent.selectOptions(await screen.findByRole('combobox'), 's5b');

    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Class 5 · B');
    expect(window.location.search).toContain('section=s5b');
  });

  it('says when the section chosen has no paper', async () => {
    show();
    await listed();
    await userEvent.selectOptions(await screen.findByRole('combobox'), 's5b');
    expect(screen.getByText(inEnglish('datesheetNoMatchTitle'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('datesheetNoMatchMessage'))).toBeInTheDocument();
  });

  it('lists every section for one the Institution does not have', async () => {
    show(`${ADDRESS}&section=gone`);
    await listed();
    await waitFor(() => expect(sectionFilter()).toHaveValue(''));
    await waitFor(() => expect(rows()).toHaveLength(2));
  });

  it('keeps nothing open over another section once one is picked', async () => {
    show(`${ADDRESS}&section=s5a`);
    await listed();
    await press('Science', 'paperRemove');
    fireEvent.change(sectionFilter(), { target: { value: 's5b' } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show the papers of another exam', async () => {
    api.list.mockImplementation(async (examId: string) => (examId === 'x1' ? papers : []));
    examsApi.list.mockResolvedValue([exam(), exam({ id: 'x2', name: 'Term 2' })]);
    const client = show();
    await listed();
    cleanup();
    show('institution=i1&year=y2&exam=x2', client);
    expect(await screen.findByText(inEnglish('datesheetEmptyTitle'))).toBeInTheDocument();
  });

  it('says in its own words why the exam could not be read', async () => {
    examsApi.list.mockRejectedValue(refused(409, 'CURRENT_YEAR_REQUIRED'));
    show();
    expect(await screen.findByText(inEnglish('errorCurrentYearRequired'))).toBeInTheDocument();
  });

  it('says there is no paper yet, with the button to add one and none to publish', async () => {
    papers = [];
    show();
    expect(await screen.findByText(inEnglish('datesheetEmptyTitle'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('datesheetEmptyMessage'))).toBeInTheDocument();
    expect(button('paperAdd')).toBeInTheDocument();
    expect(noButton('datesheetPublish')).not.toBeInTheDocument();
  });

  it.each(['', 'institution=i1&year=y2', 'institution=i1&exam=x1', 'year=y2&exam=x1'])(
    'finds no exam in the address "%s"',
    (address) => {
      show(address);
      expect(screen.getByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
      expect(examsApi.list).not.toHaveBeenCalled();
    },
  );

  it('says the exam is not found when its year does not have it', async () => {
    examsApi.list.mockResolvedValue([exam({ id: 'x2' })]);
    show();
    expect(await screen.findByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('offers to read the exam again', async () => {
    examsApi.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await listed()).toBeInTheDocument();
  });

  it('says the exam is not found when its papers are not', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await screen.findByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
  });

  it('is not for a teacher', () => {
    signedIn.roleCode = 4;
    show();
    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(examsApi.list).not.toHaveBeenCalled();
  });
});

describe('adding a paper', () => {
  it('sends what was chosen, with the usual marks', async () => {
    await openAdd();
    expect(field('paperSection')).toHaveFocus();
    expect(
      dialog().getByText(
        inEnglish('paperExamNote', { exam: 'Term 1', start: '07-09-2026', end: '12-09-2026' }),
      ),
    ).toBeInTheDocument();
    expect(field('paperDate')).toHaveAttribute('min', '2026-09-07');
    expect(field('paperDate')).toHaveAttribute('max', '2026-09-12');
    expect(field('paperRoomLabel')).toHaveAttribute('maxLength', '50');
    expect(field('paperMaxMarks')).toHaveValue('100');
    expect(field('paperPassingMarks')).toHaveValue('35');
    await fill();
    await userEvent.type(field('paperRoomLabel'), '  Lab  ');
    await userEvent.selectOptions(field('paperTeacherLabel'), 'staff1');
    await userEvent.selectOptions(field('paperInvigilatorLabel'), 'staff2');
    await save();

    expect(await screen.findByText(inEnglish('paperSaved'))).toBeInTheDocument();
    expect(api.add).toHaveBeenCalledExactlyOnceWith('x1', 's5a', 'sub2', {
      examDate: '2026-09-09',
      startTime: '10:00',
      endTime: '12:00',
      maxMarks: 100,
      passingMarks: 35,
      roomName: 'Lab',
      subjectTeacherStaffMemberId: 'staff1',
      invigilatorStaffMemberId: 'staff2',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('starts in the section the list shows, and sends no room or staff unasked', async () => {
    papers = [paper({ sectionId: 's5b', sectionName: 'B' })];
    await openAdd(`${ADDRESS}&section=s5b`);
    expect(field('paperSection')).toHaveValue('s5b');
    await fill({ section: '' });
    await save();
    await waitFor(() => expect(api.add).toHaveBeenCalledOnce());
    expect(api.add.mock.calls[0]![1]).toBe('s5b');
    expect(api.add.mock.calls[0]![3]).toMatchObject({
      roomName: null,
      subjectTeacherStaffMemberId: null,
      invigilatorStaffMemberId: null,
    });
  });

  it('asks for what is missing before anything is sent', async () => {
    await openAdd();
    set('paperMaxMarks', '');
    set('paperPassingMarks', '');
    await save();
    for (const label of [
      'paperSection',
      'paperSubject',
      'paperDate',
      'paperStart',
      'paperEnd',
      'paperMaxMarks',
      'paperPassingMarks',
    ] as const) {
      expect(field(label)).toHaveAccessibleDescription(
        expect.stringContaining(inEnglish('errorFieldRequired')),
      );
    }
    expect(api.add).not.toHaveBeenCalled();
  });

  it.each(['10:00', '09:00'])('refuses an end at %s, not after a start at 10:00', async (end) => {
    await openAdd();
    await fill({ end });
    await save();
    expect(field('paperEnd')).toHaveAccessibleDescription(inEnglish('errorPaperEndBeforeStart'));
    expect(api.add).not.toHaveBeenCalled();
  });

  it('refuses no marks, and more marks to pass than there are', async () => {
    await openAdd();
    await fill();
    set('paperMaxMarks', '0');
    set('paperPassingMarks', '0');
    await save();
    expect(field('paperMaxMarks')).toHaveAccessibleDescription(
      expect.stringContaining(inEnglish('errorPaperMaxMarks')),
    );
    set('paperMaxMarks', '50');
    set('paperPassingMarks', '51');
    await save();
    expect(field('paperPassingMarks')).toHaveAccessibleDescription(
      expect.stringContaining(inEnglish('errorPaperPassingAboveMax')),
    );
    expect(api.add).not.toHaveBeenCalled();

    // As many to pass as there are is allowed.
    set('paperPassingMarks', '50');
    await save();
    await waitFor(() => expect(api.add).toHaveBeenCalledOnce());
  });

  it('takes digits alone for the marks, at most four', async () => {
    await openAdd();
    for (const refusedText of ['1.5', '-1', '1e3', '10000']) {
      set('paperMaxMarks', refusedText);
      expect(field('paperMaxMarks')).toHaveValue('100');
    }
    set('paperMaxMarks', '1000');
    expect(field('paperMaxMarks')).toHaveValue('1000');
  });

  it('asks for the rest of a day typed in part', async () => {
    await openAdd();
    await fill({ date: '' });
    // What the browser says of a day without its year, which has no value.
    Object.defineProperty(field('paperDate'), 'validity', { configurable: true, value: { badInput: true } });
    await save();
    expect(field('paperDate')).toHaveAccessibleDescription(inEnglish('webDateIncomplete'));
    expect(api.add).not.toHaveBeenCalled();
  });

  it.each([
    ['subjectId', 'DUPLICATE', 'paperSubject', 'errorPaperDuplicate'],
    ['startTime', 'PAPER_OVERLAP', 'paperStart', 'errorPaperOverlap'],
    [
      'invigilatorStaffMemberId',
      'INVIGILATOR_DOUBLE_BOOKED',
      'paperInvigilatorLabel',
      'errorPaperInvigilatorBusy',
    ],
    ['roomName', 'ROOM_TAKEN', 'paperRoomLabel', 'errorPaperRoomTaken'],
    ['subjectId', 'SUBJECT_NOT_TAUGHT', 'paperSubject', 'errorTimetableSubjectNotTaught'],
    ['examDate', 'OUT_OF_RANGE', 'paperDate', 'errorPaperDayOutside'],
    ['maxMarks', 'OUT_OF_RANGE', 'paperMaxMarks', 'errorPaperMaxMarks'],
    ['passingMarks', 'OUT_OF_RANGE', 'paperPassingMarks', 'errorPaperPassingAboveMax'],
    ['endTime', 'OUT_OF_RANGE', 'paperEnd', 'errorPaperEndBeforeStart'],
  ] as const)('says a refusal of %s (%s) under it', async (name, code, label, words) => {
    api.add.mockRejectedValue(refused(409, code, name));
    await openAdd();
    await fill();
    await save();
    await waitFor(() =>
      expect(field(label)).toHaveAccessibleDescription(expect.stringContaining(inEnglish(words))),
    );
    expect(dialog().queryByText('refused')).not.toBeInTheDocument();
    expect(dialog().getAllByText(inEnglish(words))).toHaveLength(1);
  });

  it('has a subject taken away meanwhile chosen again', async () => {
    api.add.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE', 'subjectId'));
    await openAdd();
    await fill();
    subjects.list.mockResolvedValue([{ id: 'sub1', name: 'Mathematics' }]);
    await save();
    await waitFor(() => expect(field('paperSubject')).toHaveValue(''));
    await save();
    expect(field('paperSubject')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(api.add).toHaveBeenCalledOnce();
  });

  const withdrawals = [
    ['REFERENCE_INACTIVE', 'sectionId', 'paperSection', 'errorReferenceInactive'],
    ['STAFF_BLOCKED', 'invigilatorStaffMemberId', 'paperInvigilatorLabel', 'errorPaperStaffBlocked'],
    [
      'STAFF_NOT_AT_INSTITUTION',
      'subjectTeacherStaffMemberId',
      'paperTeacherLabel',
      'errorPaperStaffElsewhere',
    ],
  ] as const;

  it.each(withdrawals)('reads again what is offered after %s', async (code, name, label, words) => {
    api.add.mockRejectedValue(refused(422, code, name));
    await openAdd();
    await fill();
    const before = [sections.list.mock.calls.length, staff.list.mock.calls.length];
    await save();
    await waitFor(() => expect(field(label)).toHaveAccessibleDescription(inEnglish(words)));
    await waitFor(() => expect(sections.list.mock.calls.length).toBeGreaterThan(before[0]!));
    expect(staff.list.mock.calls.length).toBeGreaterThan(before[1]!);
  });

  it('keeps the form, and what was typed, when the section the list shows is closed meanwhile', async () => {
    api.add.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE', 'sectionId'));
    await openAdd(`${ADDRESS}&section=s5a`);
    await fill({ section: '' });
    await userEvent.type(field('paperRoomLabel'), 'Lab');
    sections.list.mockResolvedValue([{ id: 's5b', displayName: 'B' }]);
    await save();

    await waitFor(() => expect(field('paperSection')).toHaveValue(''));
    expect(field('paperSection')).toHaveAccessibleDescription(inEnglish('errorReferenceInactive'));
    expect(field('paperRoomLabel')).toHaveValue('Lab');
    expect(sectionFilter()).toHaveValue('');
  });

  it.each(['paperTeacherLabel', 'paperInvigilatorLabel'] as const)(
    'does not leave out in silence the one chosen for "%s" and no longer offered',
    async (label) => {
      api.add.mockRejectedValueOnce(refused(422, 'REFERENCE_INACTIVE', 'subjectId'));
      await openAdd();
      await fill();
      await userEvent.selectOptions(field(label), 'staff2');
      staff.list.mockResolvedValue({
        items: [member('staff1', 'Meera', 'Nair')],
        meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
      });
      await save();
      await waitFor(() => expect(field(label)).toHaveValue(''));
      await userEvent.selectOptions(field('paperSubject'), 'sub1');

      await save();
      expect(field(label)).toHaveAccessibleDescription(inEnglish('errorReferenceInactive'));
      expect(api.add).toHaveBeenCalledOnce();

      await save();
      await waitFor(() => expect(api.add).toHaveBeenCalledTimes(2));
      expect(api.add.mock.calls[1]![3]).toMatchObject({
        subjectTeacherStaffMemberId: null,
        invigilatorStaffMemberId: null,
      });
    },
  );

  it('saves without one whose refusal was said under their field', async () => {
    api.add.mockRejectedValueOnce(refused(422, 'STAFF_BLOCKED', 'invigilatorStaffMemberId'));
    await openAdd();
    await fill();
    await userEvent.selectOptions(field('paperInvigilatorLabel'), 'staff2');
    staff.list.mockResolvedValue({
      items: [member('staff1', 'Meera', 'Nair')],
      meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
    });
    await save();
    await waitFor(() => expect(field('paperInvigilatorLabel')).toHaveValue(''));
    // Something else is put right first: they have still been told of.
    set('paperEnd', '09:00');
    await save();
    set('paperEnd', '12:00');
    await save();
    await waitFor(() => expect(api.add).toHaveBeenCalledTimes(2));
    expect(api.add.mock.calls[1]![3]).toMatchObject({ invigilatorStaffMemberId: null });
  });

  it('takes what it said under a field back once the field is changed', async () => {
    await openAdd();
    await save();
    await userEvent.selectOptions(field('paperSubject'), 'sub2');
    expect(field('paperSubject')).not.toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(field('paperSection')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
  });

  it('takes the exam’s new days once a day is refused as outside it', async () => {
    api.add.mockRejectedValue(refused(400, 'VALIDATION_FAILED', 'examDate'));
    await openAdd();
    await fill();
    examsApi.list.mockResolvedValue([exam({ startDate: '2026-10-05', endDate: '2026-10-09' })]);

    await save();

    const moved = inEnglish('paperExamNote', { exam: 'Term 1', start: '05-10-2026', end: '09-10-2026' });
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveAccessibleDescription(moved));
  });

  it('keeps the keyboard on the page when the exam is gone', async () => {
    api.add.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openAdd();
    await fill();
    examsApi.list.mockResolvedValue([]);

    await save();

    await screen.findByText(inEnglish('errorExamNotFound'));
    await keptFocus();
  });

  it('says the exam is not found when it was taken out meanwhile', async () => {
    api.add.mockRejectedValue(refused(404, 'NOT_FOUND'));
    examsApi.list.mockResolvedValueOnce([exam()]).mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await openAdd();
    await fill();
    await save();
    expect(await dialog().findByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
    await userEvent.click(inDialog('backToList'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives way to "not found" once the exams no longer have the exam', async () => {
    api.add.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openAdd();
    await fill();
    examsApi.list.mockResolvedValue([]);
    await save();
    expect(await screen.findByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reads again whatever could not be read for its choices', async () => {
    subjects.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    staff.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await listed();
    await userEvent.click(button('paperAdd'));
    await userEvent.click(await dialog().findByRole('button', { name: inEnglish('retry') }));
    expect(await dialog().findByRole('button', { name: inEnglish('paperSave') })).toBeInTheDocument();
    await keptFocus();
    expect(subjects.list).toHaveBeenCalledTimes(2);
    expect(staff.list).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a section', () => classes.list.mockResolvedValue([])],
    ['a subject', () => subjects.list.mockResolvedValue([])],
  ])('says there is nothing to choose from without %s', async (_, none) => {
    none();
    show();
    await listed();
    await userEvent.click(button('paperAdd'));
    expect(await dialog().findByText(inEnglish('paperNoOptionsTitle'))).toBeInTheDocument();
    expect(noField('paperSubject')).not.toBeInTheDocument();
    expect(inDialog('paperSave')).toHaveAttribute('aria-disabled', 'true');
  });

  it('reads the sections again when they could not be read', async () => {
    sections.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    show();
    await listed();
    await userEvent.click(button('paperAdd'));
    const again = await dialog().findByRole('button', { name: inEnglish('retry') });
    sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);
    await userEvent.click(again);
    expect(await dialog().findByLabelText(labelled('paperSection'))).toBeInTheDocument();
    await keptFocus();
  });

  it('adds one paper on a double press', async () => {
    api.add.mockReturnValue(new Promise(() => {}));
    await openAdd();
    await fill();
    pressTwice(inDialog('paperSave'));
    await waitFor(() => expect(api.add).toHaveBeenCalled());
    expect(api.add).toHaveBeenCalledTimes(1);
  });
});

describe('changing a paper', () => {
  it('starts from what is stored, the section and the subject fixed, and sends the version', async () => {
    await openEdit();
    expect(field('paperDate')).toHaveFocus();
    // Which paper it is stays in sight, and is no field.
    expect(dialog().getByText('Class 5 · A')).toBeInTheDocument();
    expect(dialog().getByText('Mathematics')).toBeInTheDocument();
    expect(noField('paperSection')).not.toBeInTheDocument();
    expect(noField('paperSubject')).not.toBeInTheDocument();
    expect(dialog().getByText((text) => text.includes(inEnglish('paperFixedNote')))).toBeInTheDocument();
    expect(field('paperDate')).toHaveValue('2026-09-07');
    expect(field('paperStart')).toHaveValue('10:00');
    expect(field('paperEnd')).toHaveValue('12:00');
    expect(field('paperRoomLabel')).toHaveValue('Hall 1');
    expect(field('paperMaxMarks')).toHaveValue('80');
    expect(field('paperPassingMarks')).toHaveValue('28');
    expect(field('paperTeacherLabel')).toHaveValue('staff1');
    expect(field('paperInvigilatorLabel')).toHaveValue('staff2');

    await userEvent.clear(field('paperRoomLabel'));
    await userEvent.selectOptions(field('paperInvigilatorLabel'), '');
    await save();
    await waitFor(() => expect(api.change).toHaveBeenCalledOnce());
    expect(api.change).toHaveBeenCalledWith(paper(), {
      examDate: '2026-09-07',
      startTime: '10:00',
      endTime: '12:00',
      maxMarks: 80,
      passingMarks: 28,
      roomName: null,
      subjectTeacherStaffMemberId: 'staff1',
      invigilatorStaffMemberId: null,
    });
  });

  it('opens though there is nothing to choose for a new paper', async () => {
    subjects.list.mockResolvedValue([]);
    await openEdit();
    expect(inDialog('paperSave')).not.toHaveAttribute('aria-disabled');
  });

  it('says above the buttons a refusal of what cannot be changed', async () => {
    api.change.mockRejectedValue(refused(422, 'SUBJECT_NOT_TAUGHT', 'subjectId'));
    await openEdit();
    await save();
    expect(await dialog().findByText(inEnglish('errorTimetableSubjectNotTaught'))).toBeInTheDocument();
  });

  it('keeps a teacher and an invigilator who are no longer among the staff', async () => {
    staff.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, totalItems: 0, totalPages: 1 } });
    await openEdit();
    expect(field('paperTeacherLabel')).toHaveValue('staff1');
    expect(within(field('paperTeacherLabel')).getAllByRole('option')).toHaveLength(3);
    await save();
    await waitFor(() => expect(api.change).toHaveBeenCalledOnce());
    expect(api.change.mock.calls[0]![1]).toMatchObject({
      subjectTeacherStaffMemberId: 'staff1',
      invigilatorStaffMemberId: 'staff2',
    });
  });

  it('offers someone who is both only once', async () => {
    staff.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, totalItems: 0, totalPages: 1 } });
    papers = [paper({ invigilator: { id: 'staff1', displayName: 'Meera Nair' } })];
    await openEdit();
    expect(within(field('paperTeacherLabel')).getAllByRole('option')).toHaveLength(2);
  });

  it.each([
    ['VERSION_CONFLICT', 409],
    ['NOT_FOUND', 404],
  ] as const)('leads back to the list after %s', async (code, status) => {
    api.change.mockRejectedValue(refused(status, code));
    await openEdit();
    await save();
    await userEvent.click(await dialog().findByRole('button', { name: inEnglish('backToList') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    await keptFocus();
  });
});

describe('removing a paper', () => {
  it('asks first, then says it is done', async () => {
    show();
    await listed();
    await press('Science', 'paperRemove');
    expect(dialog().getByText(inEnglish('paperRemoveTitle', { subject: 'Science' }))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('paperRemoveMessage'))).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    papers = [paper()];
    await userEvent.click(inDialog('paperRemove'));

    expect(await screen.findByText(inEnglish('paperRemoved'))).toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('p2');
    await waitFor(() => expect(rows()).toHaveLength(1));
    await keptFocus();
  });

  it('keeps the keyboard on the page when the paper was gone already and the question is closed', async () => {
    api.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    await listed();
    await press('Science', 'paperRemove');
    papers = [paper()];
    await userEvent.click(inDialog('paperRemove'));
    await waitFor(() => expect(rows()).toHaveLength(1));
    await userEvent.click(inDialog('cancel'));
    await keptFocus();
  });

  it('says that a paper with marks cannot go', async () => {
    api.remove.mockRejectedValue(refused(409, 'PAPER_HAS_MARKS'));
    show();
    await listed();
    await press('Science', 'paperRemove');
    await userEvent.click(inDialog('paperRemove'));
    expect(await dialog().findByText(inEnglish('errorPaperHasMarks'))).toBeInTheDocument();
  });
});

describe('publishing', () => {
  const ask = async () => {
    show();
    await listed();
    await userEvent.click(button('datesheetPublish'));
  };
  const confirm = () => userEvent.click(inDialog('datesheetPublish'));

  it('asks first, then says it is out, keeping the keyboard on the page', async () => {
    await ask();
    expect(dialog().getByText(inEnglish('datesheetPublishTitle'))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('datesheetPublishMessage'))).toBeInTheDocument();
    expect(api.publish).not.toHaveBeenCalled();
    examsApi.list.mockResolvedValue([PUBLISHED]);
    await confirm();

    // The toast and the chip say the same.
    await waitFor(() => expect(screen.getAllByText(inEnglish('examDatesheetPublished'))).toHaveLength(2));
    expect(api.publish).toHaveBeenCalledExactlyOnceWith('x1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(noButton('datesheetPublish')).not.toBeInTheDocument();
    await keptFocus();
  });

  it('keeps the keyboard when the exam is read again before the papers are', async () => {
    await ask();
    examsApi.list.mockResolvedValue([PUBLISHED]);
    let release = () => {};
    api.list.mockReturnValue(new Promise((resolve) => (release = () => resolve(papers))));
    await confirm();
    await waitFor(() => expect(noButton('paperAdd')).toBeInTheDocument());
    expect(await screen.findAllByText(inEnglish('examDatesheetPublished'))).not.toHaveLength(0);
    await act(async () => release());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await keptFocus();
  });

  it('asks nothing more once it is cancelled', async () => {
    await ask();
    await userEvent.click(inDialog('cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.publish).not.toHaveBeenCalled();
  });

  it('keeps saying why when it was published meanwhile, though its button is gone', async () => {
    api.publish.mockRejectedValue(refused(409, 'DATESHEET_PUBLISHED'));
    await ask();
    examsApi.list.mockResolvedValue([PUBLISHED]);
    await confirm();

    // The one left is the question's own.
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: inEnglish('datesheetPublish') })).toHaveLength(1),
    );
    expect(dialog().getByText(inEnglish('errorDatesheetPublished'))).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    await keptFocus();
  });

  it('keeps saying why when the last paper went meanwhile', async () => {
    api.publish.mockRejectedValue(refused(422, 'DATESHEET_EMPTY'));
    await ask();
    papers = [];
    await confirm();

    expect(await screen.findByText(inEnglish('datesheetEmptyTitle'))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('errorDatesheetEmpty'))).toBeInTheDocument();
    await userEvent.click(inDialog('cancel'));
    await keptFocus();
  });

  it('starts clean when it is asked again', async () => {
    api.publish.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await ask();
    await confirm();
    await dialog().findByRole('alert');
    await userEvent.click(inDialog('cancel'));
    await userEvent.click(button('datesheetPublish'));
    expect(dialog().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says the exam is not found, not a paper', async () => {
    api.publish.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await ask();
    examsApi.list.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await confirm();
    expect(await dialog().findByText(inEnglish('errorExamNotFound'))).toBeInTheDocument();
  });

  it('publishes once on a double press', async () => {
    api.publish.mockReturnValue(new Promise(() => {}));
    await ask();
    pressTwice(inDialog('datesheetPublish'));
    await waitFor(() => expect(api.publish).toHaveBeenCalled());
    expect(api.publish).toHaveBeenCalledTimes(1);
  });
});
