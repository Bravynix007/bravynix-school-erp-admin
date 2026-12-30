import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createExamsApi } from './exams-api';
import { currentYearKey } from '../academic-years/use-academic-years';
import { ExamsScreen } from './exams-screen';
import type { Exam } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deactivate: vi.fn(),
}));
vi.mock('./exams-api', async (original) => ({ ...(await original<object>()), examsApi: api }));

const institutions = vi.hoisted(() => vi.fn());
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: { list: institutions } }));

const years = vi.hoisted(() => vi.fn());
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: { list: years } }));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } },
  }),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const year = (id: string, name: string, startDate: string, endDate: string, isCurrent = false) => ({
  id,
  institutionId: 'i1',
  name,
  startDate,
  endDate,
  isCurrent,
  version: 1,
});
const NOW = year('y2', '2026-27', '2026-06-01', '2027-03-31', true);
const BEFORE = year('y1', '2025-26', '2025-06-01', '2026-03-31');

function exam(overrides: Partial<Exam> = {}): Exam {
  return {
    id: 'e1',
    institutionId: 'i1',
    academicYearId: 'y2',
    name: 'Term 1',
    examType: 2,
    startDate: '2026-09-07',
    endDate: '2026-09-12',
    datesheetPublishedAt: null,
    version: 4,
    ...overrides,
  };
}
const unitTest = exam({
  id: 'e2',
  name: 'Unit test 1',
  examType: 1,
  datesheetPublishedAt: '2026-07-01T04:30:00.000Z',
});

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/school/exams');
  signedIn.roleCode = 3;
  institutions.mockResolvedValue([
    { id: 'i1', name: 'Sri Vidya High School', code: 'SVHS', place: null, boardCode: null, logoUrl: null },
  ]);
  years.mockResolvedValue([NOW, BEFORE]);
  api.list.mockResolvedValue([unitTest, exam()]);
  api.create.mockResolvedValue(exam());
  api.update.mockResolvedValue(exam());
  api.deactivate.mockResolvedValue(null);
});

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <ExamsScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return { ...view, queryClient };
}

type Word = Parameters<typeof inEnglish>[0];
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const listed = () => screen.findByRole('table', { name: inEnglish('examsTitle') });
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const row = (name: string) => rows().find((one) => within(one).queryByText(name))!;
const press = (name: string, action: Word) =>
  userEvent.click(within(row(name)).getByRole('button', { name: inEnglish(action) }));
const yearSelect = () => screen.getByRole('combobox', { name: inEnglish('examsFilterYear') });
const dialog = () => within(screen.getByRole('dialog'));
const field = (label: Word) =>
  dialog().getByLabelText<HTMLInputElement>((text) => text.startsWith(inEnglish(label)));
const fill = async ({ name = 'Term 2', type = '2', start = '2026-12-01', end = '2026-12-05' } = {}) => {
  if (name) await userEvent.type(field('examName'), name);
  if (type) await userEvent.selectOptions(field('examType'), type);
  fireEvent.change(field('examStart'), { target: { value: start } });
  fireEvent.change(field('examEnd'), { target: { value: end } });
};
const save = () => userEvent.click(dialog().getByRole('button', { name: inEnglish('examSave') }));
const openAdd = async () => {
  show();
  await listed();
  await userEvent.click(button('examAdd'));
};

describe('the calls', () => {
  it('go where API design 10.4 has them', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createExamsApi({ data } as unknown as ApiClient);
    const fields = { name: 'Term 2', examType: 2, startDate: '2026-12-01', endDate: '2026-12-05' };

    await calls.list('i1');
    await calls.list('i1', 'y1');
    await calls.create('i1', 'y2', fields);
    await calls.update(exam(), fields);
    await calls.deactivate('e/1');

    expect(data.mock.calls).toEqual([
      ['exams', { query: { institutionId: 'i1', academicYearId: undefined } }],
      ['exams', { query: { institutionId: 'i1', academicYearId: 'y1' } }],
      ['exams', { method: 'POST', body: { institutionId: 'i1', academicYearId: 'y2', ...fields } }],
      ['exams/e1', { method: 'PATCH', body: { version: 4, ...fields } }],
      ['exams/e%2F1', { method: 'DELETE' }],
    ]);
  });
});

describe('the list', () => {
  it('shows the exams of the current year, with their kind, days and datesheet', async () => {
    show();
    await listed();

    expect(api.list).toHaveBeenCalledExactlyOnceWith('i1', undefined);
    await waitFor(() => expect(yearSelect()).toHaveValue('y2'));
    expect(row('Unit test 1')).toHaveTextContent(inEnglish('examTypeUnitTest'));
    expect(row('Unit test 1')).toHaveTextContent(
      inEnglish('examDates', { start: '07-09-2026', end: '12-09-2026' }),
    );
    expect(row('Unit test 1')).toHaveTextContent(inEnglish('examDatesheetPublished'));
    expect(row('Term 1')).toHaveTextContent(inEnglish('examTypeMidTerm'));
    expect(row('Term 1')).not.toHaveTextContent(inEnglish('examDatesheetPublished'));

    // The datesheet is found in the exams of its year, and each link is told apart by its exam.
    const datesheet = within(row('Term 1')).getByRole('link', { name: inEnglish('examDatesheet') });
    expect(datesheet).toHaveAttribute('href', '/school/exams/datesheet?institution=i1&year=y2&exam=e1');
    expect(datesheet).toHaveAccessibleDescription('Term 1');
  });

  it('shows the year picked, and keeps it in the address', async () => {
    show();
    await listed();
    api.list.mockResolvedValue([exam({ id: 'e0', name: 'Last annual', academicYearId: 'y1' })]);
    await userEvent.selectOptions(await screen.findByRole('combobox'), 'y1');

    expect(await screen.findByText('Last annual')).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i1', 'y1');
    expect(window.location.search).toBe('?year=y1');
  });

  it('starts at the year the address names, and at the current one when it names no year of theirs', async () => {
    window.history.replaceState(null, '', '/school/exams?year=y1');
    const first = show();
    await listed();
    expect(api.list).toHaveBeenLastCalledWith('i1', 'y1');
    await waitFor(() => expect(yearSelect()).toHaveValue('y1'));
    first.unmount();

    window.history.replaceState(null, '', '/school/exams?year=gone');
    show();
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('i1', undefined));
    await waitFor(() => expect(yearSelect()).toHaveValue('y2'));
  });

  it('lets another year be picked when there is no current one', async () => {
    years.mockResolvedValue([BEFORE]);
    api.list.mockRejectedValueOnce(refused(422, 'CURRENT_YEAR_REQUIRED'));
    show();

    expect(await screen.findByText(inEnglish('errorCurrentYearRequired'))).toBeInTheDocument();
    await userEvent.selectOptions(yearSelect(), 'y1');
    expect(await listed()).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith('i1', 'y1');
  });

  it('keeps the current year’s list with what one Institution’s current year decides', async () => {
    const { queryClient } = show();
    await listed();
    // Thrown away when another year is made current, and never shown for another Institution.
    expect(queryClient.getQueryData([...currentYearKey('i1'), 'exams', ''])).toHaveLength(2);
  });

  it('starts afresh when the year changes under an open dialog', async () => {
    await openAdd();
    await userEvent.type(field('examName'), 'Term 2');
    // As the browser's Back does, which no dialog holds off.
    fireEvent.change(yearSelect(), { target: { value: 'y1' } });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('reads the Institutions again when the list says this one is not the person’s', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await screen.findByText(inEnglish('errorInstitutionNotFound'))).toBeInTheDocument();
    await waitFor(() => expect(institutions).toHaveBeenCalledTimes(2));
  });

  it('says there is none yet, with the button to add one', async () => {
    api.list.mockResolvedValue([]);
    show();
    expect(await screen.findByText(inEnglish('examsEmptyTitle'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('examsEmptyMessage'))).toBeInTheDocument();
    expect(button('examAdd')).toBeInTheDocument();
  });

  it('is not for a teacher', () => {
    signedIn.roleCode = 4;
    show();
    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('adding an exam', () => {
  it('sends it to the year shown, whose days bound it', async () => {
    await openAdd();
    expect(dialog().getByText(inEnglish('examYearNote', { year: '2026-27' }))).toBeInTheDocument();
    for (const day of [field('examStart'), field('examEnd')]) {
      expect(day).toHaveAttribute('min', '2026-06-01');
      expect(day).toHaveAttribute('max', '2027-03-31');
    }
    expect(field('examName')).toHaveAttribute('maxLength', '100');
    await fill({ name: '  Term 2  ' });
    await save();

    expect(await screen.findByText(inEnglish('examSaved'))).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledExactlyOnceWith('i1', 'y2', {
      name: 'Term 2',
      examType: 2,
      startDate: '2026-12-01',
      endDate: '2026-12-05',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('asks for all four before anything is sent', async () => {
    await openAdd();
    await save();
    for (const label of ['examName', 'examType', 'examStart', 'examEnd'] as const) {
      expect(field(label)).toHaveAccessibleDescription(
        expect.stringContaining(inEnglish('errorFieldRequired')),
      );
    }
    expect(api.create).not.toHaveBeenCalled();
  });

  it('refuses an end before the start', async () => {
    await openAdd();
    await fill({ start: '2026-12-05', end: '2026-12-01' });
    await save();
    expect(field('examEnd')).toHaveAccessibleDescription(inEnglish('errorExamEndOutside'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it.each([
    ['name', 'DUPLICATE', 'examName', 'errorExamDuplicate'],
    ['startDate', 'OUT_OF_RANGE', 'examStart', 'errorExamStartOutside'],
    ['endDate', 'OUT_OF_RANGE', 'examEnd', 'errorExamEndOutside'],
  ] as const)('says a refusal of %s under it, in the app’s words', async (name, code, label, words) => {
    api.create.mockRejectedValue(refused(400, code, name));
    await openAdd();
    await fill();
    await save();
    await waitFor(() => expect(field(label)).toHaveAccessibleDescription(inEnglish(words)));
    expect(dialog().queryByText('refused')).not.toBeInTheDocument();
  });

  it('takes an exam of one day', async () => {
    await openAdd();
    await fill({ start: '2026-12-01', end: '2026-12-01' });
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(api.create.mock.calls[0]![2]).toMatchObject({ startDate: '2026-12-01', endDate: '2026-12-01' });
  });

  it('asks for the rest of a day typed in part, and sends nothing', async () => {
    await openAdd();
    await fill();
    // What the browser says of a day without its year, which has no value.
    Object.defineProperty(field('examEnd'), 'validity', { configurable: true, value: { badInput: true } });
    await save();
    expect(field('examEnd')).toHaveAccessibleDescription(inEnglish('webDateIncomplete'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('drops what was said under a field once the field is changed', async () => {
    await openAdd();
    await save();
    await userEvent.type(field('examName'), 'T');
    expect(field('examName')).not.toHaveAccessibleDescription(
      expect.stringContaining(inEnglish('errorFieldRequired')),
    );
    expect(field('examType')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
  });

  it('says that the year was deactivated meanwhile', async () => {
    api.create.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    await openAdd();
    await fill();
    await save();
    expect(await dialog().findByText(inEnglish('errorExamYearInactive'))).toBeInTheDocument();
  });

  it('stops offering a year refused as deactivated, once the dialog is closed', async () => {
    api.create.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    window.history.replaceState(null, '', '/school/exams?year=y1');
    await openAdd();
    await fill({ start: '2025-12-01', end: '2025-12-05' });
    years.mockResolvedValue([NOW]);
    await save();
    expect(await dialog().findByText(inEnglish('errorExamYearInactive'))).toBeInTheDocument();
    // Still on the year that was picked, with what was typed.
    expect(field('examName')).toHaveValue('Term 2');
    expect(years).toHaveBeenCalledOnce();

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    await waitFor(() => expect(yearSelect()).toHaveValue('y2'));
    expect(within(yearSelect()).queryByRole('option', { name: '2025-26' })).not.toBeInTheDocument();
    // The list that had the keyboard went with the year.
    await waitFor(() => expect(yearSelect()).toHaveFocus());
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith('i1', undefined));
  });

  it('adds one exam on a double press', async () => {
    api.create.mockReturnValue(new Promise(() => {}));
    await openAdd();
    await fill();
    const submit = dialog().getByRole('button', { name: inEnglish('examSave') });
    // Both presses before the button can show that it is busy.
    act(() => {
      submit.click();
      submit.click();
    });
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});

describe('changing an exam', () => {
  it('starts from what is stored and sends it with the version that was read', async () => {
    show();
    await listed();
    await press('Term 1', 'examEdit');
    expect(field('examName')).toHaveValue('Term 1');
    expect(field('examType')).toHaveValue('2');
    expect(field('examStart')).toHaveValue('2026-09-07');
    expect(field('examEnd')).toHaveValue('2026-09-12');
    await userEvent.clear(field('examName'));
    await userEvent.type(field('examName'), 'Term one');
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update).toHaveBeenCalledWith(exam(), {
      name: 'Term one',
      examType: 2,
      startDate: '2026-09-07',
      endDate: '2026-09-12',
    });
  });

  it('keeps the days of the exam’s own year', async () => {
    // Read for the year shown, and moved to another since.
    api.list.mockResolvedValue([exam({ academicYearId: 'y1' })]);
    show();
    await listed();
    await press('Term 1', 'examEdit');
    expect(field('examStart')).toHaveAttribute('min', '2025-06-01');
    expect(field('examEnd')).toHaveAttribute('max', '2026-03-31');
  });

  it.each([
    ['PAPER_OUTSIDE_EXAM', 'errorExamPaperOutside'],
    ['NOT_FOUND', 'errorExamNotFound'],
  ] as const)('says why it was refused: %s', async (code, words) => {
    api.update.mockRejectedValue(refused(code === 'NOT_FOUND' ? 404 : 409, code));
    show();
    await listed();
    await press('Term 1', 'examEdit');
    await save();
    expect(await dialog().findByText(inEnglish(words))).toBeInTheDocument();
  });

  it('leads back to the list from a stale copy', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await listed();
    await press('Term 1', 'examEdit');
    await save();
    await userEvent.click(await dialog().findByRole('button', { name: inEnglish('backToList') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('deactivating an exam', () => {
  it('asks first, then says it is done', async () => {
    show();
    await listed();
    await press('Term 1', 'examDeactivate');
    expect(dialog().getByText(inEnglish('examDeactivateTitle', { name: 'Term 1' }))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('examDeactivateMessage'))).toBeInTheDocument();
    expect(api.deactivate).not.toHaveBeenCalled();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('examDeactivate') }));

    expect(await screen.findByText(inEnglish('examDeactivated'))).toBeInTheDocument();
    expect(api.deactivate).toHaveBeenCalledExactlyOnceWith('e1');
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('says that an exam with papers cannot go', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'EXAM_IN_USE'));
    show();
    await listed();
    await press('Term 1', 'examDeactivate');
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('examDeactivate') }));
    expect(await dialog().findByText(inEnglish('errorExamInUse'))).toBeInTheDocument();
  });
});
