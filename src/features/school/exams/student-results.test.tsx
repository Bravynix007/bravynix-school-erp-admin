import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createResultsApi } from './results-api';
import { ClassroomResultsScreen, StudentResultsScreen } from './student-results-screen';
import type { ResultCard, StudentResults } from './types';

const api = vi.hoisted(() => ({ ofStudent: vi.fn() }));
vi.mock('./results-api', async (original) => ({ ...(await original<object>()), resultsApi: api }));
const students = vi.hoisted(() => ({ get: vi.fn(), getInClassroom: vi.fn() }));
vi.mock('../students/students-api', () => ({ studentsApi: students }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { ...signedIn, societyId: 's1' } } } }),
}));

const card = (overrides: Partial<ResultCard> = {}): ResultCard => ({
  exam: { id: 'x1', name: 'Term 1' },
  publishedAt: null,
  totalObtained: 71.5,
  totalMax: 130,
  percentage: 55,
  gradeName: 'B',
  isPassed: true,
  subjects: [
    { subject: 'Mathematics', maxMarks: 80, obtainedMarks: 71.5, isAbsent: false, verifiedBy: 'Meera Nair' },
    { subject: 'Science', maxMarks: 50, obtainedMarks: null, isAbsent: true, verifiedBy: null },
  ],
  ...overrides,
});

const YEARS = [
  { id: 'y2', name: '2026-2027', isCurrent: true },
  { id: 'y1', name: '2025-2026', isCurrent: false },
];
const year = (results: ResultCard[]): StudentResults => ({ years: YEARS, results });

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  signedIn.roleCode = 3;
  const student = { id: 'st1', institutionId: 'i1', firstName: 'Asha', lastName: 'Rao' };
  students.get.mockResolvedValue(student);
  students.getInClassroom.mockResolvedValue(student);
  api.ofStudent.mockResolvedValue(
    year([card(), card({ exam: { id: 'x2', name: 'Term 2' }, publishedAt: '2026-10-01T04:30:00.000Z' })]),
  );
});

function show(Screen = StudentResultsScreen, address = 'id=st1') {
  window.history.replaceState(null, '', `/school/students/results?${address}`);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}
    >
      <WordsProvider>
        <Screen />
      </WordsProvider>
    </QueryClientProvider>,
  );
}

const cardOf = async (exam: string) =>
  within((await screen.findByRole('heading', { level: 2, name: exam })).parentElement!);
const yearPicker = () => screen.getByRole('combobox', { name: inEnglish('examsFilterYear') });

describe('a student’s exam results', () => {
  it('shows each exam with its marks, and whether parents see it', async () => {
    show();
    const first = await cardOf('Term 1');
    expect(
      first.getByText(inEnglish('resultsStudentMarks', { obtained: 71.5, total: 130, percentage: 55 })),
    ).toBeInTheDocument();
    expect(first.getByText(inEnglish('resultsGrade', { grade: 'B' }))).toBeInTheDocument();
    expect(first.getByText(inEnglish('resultsPassed'))).toBeInTheDocument();
    expect(first.getByText(inEnglish('studentResultsNotPublished'))).toBeInTheDocument();
    expect(
      first.getByText(inEnglish('studentResultsSubjectMarks', { obtained: 71.5, max: 80 })),
    ).toBeInTheDocument();
    expect(
      first.getByText(inEnglish('studentResultsVerifiedBy', { name: 'Meera Nair' })),
    ).toBeInTheDocument();
    expect(first.getByText(inEnglish('studentResultsAbsent'))).toBeInTheDocument();
    const second = await cardOf('Term 2');
    expect(second.getByText(/Published on 01-10-2026/)).toBeInTheDocument();
    expect(second.queryByText(inEnglish('studentResultsNotPublished'))).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/students/view?id=st1',
    );
    expect(api.ofStudent).toHaveBeenCalledWith('st1', undefined);
  });

  it('is a teacher’s too, under My students', async () => {
    signedIn.roleCode = 4;
    show(ClassroomResultsScreen);
    await cardOf('Term 1');
    expect(screen.getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/school/my-students/view?id=st1',
    );
    expect(students.getInClassroom).toHaveBeenCalledWith('st1');
    expect(students.get).not.toHaveBeenCalled();
  });

  it('reads another year when one is picked, keeping the years to choose from', async () => {
    show();
    await cardOf('Term 1');
    expect(yearPicker()).toHaveValue('y2');
    let answer!: (read: StudentResults) => void;
    api.ofStudent.mockReturnValue(new Promise((done) => (answer = done)));
    await userEvent.selectOptions(yearPicker(), 'y1');
    expect(api.ofStudent).toHaveBeenLastCalledWith('st1', 'y1');
    // Nothing of the year before is shown under the one picked.
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
    expect(yearPicker()).toHaveValue('y1');
    answer(year([]));
    expect(await screen.findByText(inEnglish('studentResultsEmptyTitle'))).toBeInTheDocument();
    expect(window.location.search).toContain('year=y1');
  });

  it('keeps the years to choose from when one cannot be read', async () => {
    show();
    await cardOf('Term 1');
    api.ofStudent.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await userEvent.selectOptions(yearPicker(), 'y1');
    const retry = await screen.findByRole('button', { name: inEnglish('retry') });
    expect(yearPicker()).toHaveValue('y1');
    api.ofStudent.mockResolvedValue(year([card()]));
    await userEvent.click(retry);
    await cardOf('Term 1');
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it.each([
    [422, 'CURRENT_YEAR_REQUIRED', 'errorStudentResultsNoYear'],
    [403, 'NOT_ASSIGNED', 'errorStudentResultsNotAssigned'],
    [404, 'NOT_FOUND', 'errorStudentResultsNotFound'],
  ] as const)('says %i %s in the app’s words', async (status, code, word) => {
    api.ofStudent.mockRejectedValue(refused(status, code));
    show();
    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('asks the server for one year, or for the current one', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const calls = createResultsApi({ data } as unknown as ApiClient);
    await calls.ofStudent('st 1');
    await calls.ofStudent('st1', 'y1');
    expect(data.mock.calls).toEqual([
      ['students/st%201/results', { query: { academicYearId: undefined } }],
      ['students/st1/results', { query: { academicYearId: 'y1' } }],
    ]);
  });
});
