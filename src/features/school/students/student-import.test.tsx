import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createImportsApi } from '../imports/imports-api';
import type { ImportRun, RowMistake } from '../imports/types';
import { StudentImportScreen } from './student-import-screen';

const api = vi.hoisted(() => ({ sample: vi.fn(), start: vi.fn(), get: vi.fn() }));
vi.mock('../imports/imports-api', async (original) => ({ ...(await original<object>()), importsApi: api }));
const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-file', async (original) => ({
  ...(await original<object>()),
  uploadFile: upload,
}));
const saved = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/save-file', () => ({ saveFile: saved }));
const years = vi.hoisted(() => vi.fn());
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: { list: years } }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const YEARS = [
  { id: 'y2', name: '2027-28', startDate: '2027-06-01', isCurrent: false },
  { id: 'y1', name: '2026-27', startDate: '2026-06-01', isCurrent: true },
];

/** A run as IMP-03 answers it: Completed, unless said otherwise. */
function run(
  change: Partial<Omit<ImportRun, 'result'>> = {},
  result: Partial<ImportRun['result']> = {},
): ImportRun {
  return {
    id: 'run1',
    checkOnly: true,
    runStatus: 3,
    error: null,
    ...change,
    result: {
      totalRows: 10,
      processedRows: 10,
      importedRows: 10,
      skippedRows: 0,
      overCapacity: false,
      rowErrors: [],
      ...result,
    },
  };
}

const mistake = (row: number, column: string | null, value: string | null): RowMistake => ({
  row,
  column,
  value,
  message: `Row ${row} is wrong.`,
  fix: column === null ? null : `Fix the ${column}.`,
});

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

const csv = (name = 'students.csv', type = 'text/csv') => new File(['Name,RollNumber\n'], name, { type });

let queryClient: QueryClient;

function show(query = 'institution=i1') {
  window.history.replaceState(null, '', `/school/students/import?${query}`);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <StudentImportScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
/** The dialog of the computer offers only what `accept` names, and still lets the person choose anything. */
const choose = (file: File) =>
  userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText('Choose CSV file'), file);
const checkButton = () => screen.getByRole('button', { name: 'Check file' });
const year = () => screen.getByLabelText<HTMLSelectElement>(/^Academic year/);
const card = (name: string) => screen.findByRole('heading', { level: 2, name });
const keys = () => api.start.mock.calls.map((call) => call[1] as string);
/** The one refusal on the page: the toasts keep an empty alert region of their own. */
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });
const noBanner = () => screen.queryAllByRole('alert').filter((alert) => alert.textContent);
/** The list in the card, or under it, that this names. */
const items = (list: HTMLElement) => within(list).getAllByRole('listitem');
const columnList = () =>
  screen.getByRole('heading', { name: 'What goes in each column' }).parentElement!.querySelector('ul')!;
const mistakeList = () => screen.getByRole('heading', { name: /^Row 3/ }).closest('ul')!;

/** The form with a file up, ready to be checked. */
async function chosen() {
  show();
  await screen.findByRole('button', { name: 'Check file' });
  await choose(csv());
  await waitFor(() => expect(checkButton()).toBeEnabled());
}

/** Past the check, showing what `found` says. */
async function checked(found: ImportRun, title: string) {
  api.get.mockResolvedValue(found);
  await chosen();
  await press('Check file');
  await card(title);
}

beforeEach(() => {
  vi.resetAllMocks();
  years.mockResolvedValue(YEARS);
  upload.mockResolvedValue({ id: 'f1' });
  // Each start is a run of its own.
  let runs = 0;
  api.start.mockImplementation(async () => ({ importId: `run${++runs}` }));
});
afterEach(() => vi.useRealTimers());

describe('the import form', () => {
  it('shows the sample, what goes in each column, and waits for a file', async () => {
    show();
    await screen.findByRole('button', { name: 'Check file' });
    expect(items(columnList()).map((column) => column.textContent)).toEqual([
      'NameRequiredFull name, such as Asha Rao',
      'RollNumberRequiredNo two the same in a section',
      'ClassRequiredAs named in your school, such as 5th',
      'SectionRequiredSuch as A',
      'GuardianNameRequiredParent or guardian',
      'GuardianPhoneRequired10 digits',
      'GuardianEmailRequiredThe parent signs in with it',
    ]);
    expect(screen.getByText('A CSV file, up to 5 MB.')).toBeInTheDocument();
    expect(year().value).toBe('y1');
    expect(checkButton()).toBeDisabled();
  });

  it('hands the sample file to the browser and says so', async () => {
    const file = new Blob(['Name\n'], { type: 'text/csv' });
    api.sample.mockResolvedValue(file);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Download sample file' }));
    expect(await screen.findByText('Sample file saved.')).toBeInTheDocument();
    expect(api.sample).toHaveBeenCalledWith('students');
    expect(saved).toHaveBeenCalledWith(file, 'students-sample.csv');
  });

  it('says why the sample could not be read', async () => {
    api.sample.mockRejectedValue(refused(403, 'FORBIDDEN'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Download sample file' }));
    expect(await banner()).toHaveTextContent("You don't have access to this.");
    expect(saved).not.toHaveBeenCalled();
  });

  it.each([
    ['', 'students.CSV'],
    ['application/vnd.ms-excel', 'students.csv'],
  ])('sends a .csv file the computer calls "%s" as a CSV file', async (type, name) => {
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv(name, type));
    await waitFor(() => expect(checkButton()).toBeEnabled());
    const [target, file] = upload.mock.calls[0]! as [object, File];
    expect(target).toEqual({ purpose: 12, institutionId: 'i1' });
    expect([file.name, file.type, file.size]).toEqual([name, 'text/csv', 16]);
    expect(screen.getByText(`${name} · 16 B`)).toBeInTheDocument();
  });

  it('refuses a file that is not a .csv without sending it', async () => {
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(new File(['x'], 'students.xlsx'));
    expect(await banner()).toHaveTextContent("This kind of file can't be used here. Choose a different one.");
    expect(upload).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(checkButton()).toBeDisabled();
  });

  it('sends the same file again after an upload that may pass', async () => {
    upload.mockRejectedValueOnce(ApiError.network(new TypeError('offline')));
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv());
    await banner();
    expect(screen.getByText('students.csv · 16 B')).toBeInTheDocument();
    await press('Try again');
    // The button that was pressed is gone: the keyboard is on the one that stays.
    expect(screen.getByRole('button', { name: 'Change file' })).toHaveFocus();
    await waitFor(() => expect(checkButton()).toBeEnabled());
    expect(upload).toHaveBeenCalledTimes(2);
    expect(noBanner()).toEqual([]);
  });

  it('keeps nothing of a file that will be refused again, and takes a chosen one away', async () => {
    upload.mockRejectedValueOnce(refused(422, 'FILE_CHECK_FAILED'));
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv());
    expect(await banner()).toHaveTextContent('The file is damaged');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.queryByText('students.csv · 16 B')).not.toBeInTheDocument();

    await choose(csv());
    await waitFor(() => expect(checkButton()).toBeEnabled());
    await press('Remove file');
    expect(screen.getByRole('button', { name: 'Choose CSV file' })).toHaveFocus();
    expect(checkButton()).toBeDisabled();
    expect(screen.getByText('A CSV file, up to 5 MB.')).toBeInTheDocument();
  });

  it('asks for a class first when there is no academic year', async () => {
    years.mockResolvedValue([]);
    show();
    expect(await screen.findByText('Set up a class first')).toBeInTheDocument();
  });

  it('offers to read the years again when they could not be read', async () => {
    years.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Check file' })).toBeInTheDocument();
  });

  it('says of an address that names no school that there is none', () => {
    show('');
    expect(screen.getByRole('heading', { name: /This Institution could not be found/ })).toBeInTheDocument();
  });
});

describe('the check and the import', () => {
  it('checks the file, adds the correct rows and says what was skipped', async () => {
    api.get.mockResolvedValueOnce(
      run(
        {},
        { importedRows: 8, skippedRows: 2, rowErrors: [mistake(3, 'Class', '9th'), mistake(5, null, null)] },
      ),
    );
    api.get.mockResolvedValueOnce(
      run({ checkOnly: false }, { importedRows: 8, skippedRows: 2, overCapacity: true }),
    );
    await chosen();
    const read = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    await press('Check file');
    await card('8 rows are ready, 2 have mistakes');
    expect(api.start).toHaveBeenLastCalledWith(
      {
        institutionId: 'i1',
        importType: 1,
        fileId: 'f1',
        academicYearId: 'y1',
        checkOnly: true,
      },
      expect.any(String),
    );
    // A check saves nothing, so nothing is read again.
    expect(read).not.toHaveBeenCalled();
    expect(screen.getByText('students.csv · Nothing is saved yet.')).toBeInTheDocument();
    const mistakes = items(mistakeList());
    expect(mistakes.map((item) => item.textContent)).toEqual([
      'Row 3 · ClassIn your file: 9thRow 3 is wrong.How to fix: Fix the Class.',
      'Row 5Row 5 is wrong.',
    ]);
    expect(within(mistakes[0]!).getByText('9th').tagName).toBe('STRONG');

    await press('Add the 8 correct rows');
    await card('Upload finished');
    expect(api.start).toHaveBeenLastCalledWith(
      expect.objectContaining({ fileId: 'f1', academicYearId: 'y1', checkOnly: false }),
      expect.any(String),
    );
    expect(keys()[0]).not.toBe(keys()[1]);
    expect(screen.getByText('8 students added, 2 rows skipped', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Some sections now hold more students than their capacity.')).toBeInTheDocument();
    // The list and the classes' counts, when it started and when it ended.
    const again = read.mock.calls.map(([filter]) => filter?.queryKey);
    expect(again).toEqual([
      ['school', 'students'],
      ['school', 'classes'],
      ['school', 'students'],
      ['school', 'classes'],
    ]);
    read.mockRestore();
  });

  it('goes back to the list as it was once it is done', async () => {
    api.get.mockResolvedValueOnce(run());
    api.get.mockResolvedValueOnce(run({ checkOnly: false }));
    show('institution=i1&class=c5&page=2');
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv());
    await waitFor(() => expect(checkButton()).toBeEnabled());
    await press('Check file');
    await card('All 10 rows are ready');
    await press('Add 10 students');
    await card('Upload finished');
    expect(screen.getByRole('link', { name: 'Done' })).toHaveAttribute(
      'href',
      '/school/students?class=c5&page=2',
    );
    expect(screen.queryByRole('button', { name: 'Choose another file' })).not.toBeInTheDocument();
  });

  it('says how far the worker has got, looking every 2 seconds and then every 5', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const looked: number[] = [];
    let found = run({ runStatus: 1 }, { totalRows: null, processedRows: 0 });
    api.get.mockImplementation(async () => {
      looked.push(Date.now());
      return found;
    });
    await chosen();
    await press('Check file');
    await card('Checking the file');
    expect(screen.getByText('Waiting to start.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText(/Nothing is saved while the file is checked/)).toBeInTheDocument();

    found = run({ runStatus: 2 }, { processedRows: 4 });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.getByRole('progressbar', { name: 'Checking the file' })).toHaveAttribute(
      'aria-valuetext',
      '4 of 10 rows done',
    );
    // 30 seconds of looks at the fast pace, then the slow one.
    await act(() => vi.advanceTimersByTimeAsync(40_000));
    const gaps = looked.slice(1).map((at, index) => Math.round((at - looked[index]!) / 1000));
    expect(gaps).toEqual([...Array<number>(15).fill(2), 5, 5]);

    found = run();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await card('All 10 rows are ready');
    const done = looked.length;
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(looked).toHaveLength(done);
  });

  it('puts the keyboard and the words of the screen reader on what each step shows', async () => {
    api.get.mockResolvedValue(run());
    await chosen();
    await press('Check file');
    await card('All 10 rows are ready');
    const said = screen
      .getAllByRole('status')
      .find((region) => region.textContent === 'All 10 rows are ready');
    expect(said).toBeDefined();
    await waitFor(() => expect(said!.parentElement).toHaveFocus());
  });

  it('stops asking after a look that failed, and takes it up again when asked', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.get.mockRejectedValueOnce(ApiError.network(new TypeError('offline')));
    api.get.mockResolvedValue(run());
    await chosen();
    await press('Check file');
    expect(await banner()).toHaveTextContent("Can't reach");
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(api.get).toHaveBeenCalledTimes(1);
    await press('Check again');
    await card('All 10 rows are ready');
  });

  it('says that a run is gone', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await chosen();
    await press('Check file');
    expect(await banner()).toHaveTextContent('This upload is no longer available.');
  });

  it.each([
    ['CSV_HEADER_INVALID', /The first row of the file is not the column names/],
    ['CSV_TOO_LARGE', /more than 5,000 rows/],
    ['CSV_UNREADABLE', /could not be read/],
    ['SOMETHING_NEW', /Something went wrong on our side/],
  ])('says why a check that read no row failed: %s', async (code, words) => {
    await checked(
      run({ runStatus: 4, error: { code } }, { totalRows: null, processedRows: 0, importedRows: 0 }),
      'The file could not be checked',
    );
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add / })).not.toBeInTheDocument();
    await press('Choose another file');
    expect(screen.getByText('A CSV file, up to 5 MB.')).toBeInTheDocument();
  });

  it('keeps the year and takes the file away for another one', async () => {
    api.get.mockResolvedValue(run({}, { importedRows: 0, skippedRows: 3 }));
    await chosen();
    await userEvent.selectOptions(year(), 'y2');
    await press('Check file');
    await card('No row is ready, 3 have mistakes');
    expect(screen.queryByRole('button', { name: /^Add / })).not.toBeInTheDocument();
    await press('Choose a corrected file');
    expect(year().value).toBe('y2');
    expect(checkButton()).toBeDisabled();
  });

  it('says when more rows have mistakes than are listed', async () => {
    await checked(
      run(
        {},
        {
          importedRows: 1,
          skippedRows: 1200,
          rowErrors: [mistake(2, 'Name', null), mistake(2, 'Class', null)],
        },
      ),
      '1 row is ready, 1200 have mistakes',
    );
    expect(screen.getByText('Showing the first 1 of 1200 rows with mistakes.')).toBeInTheDocument();
    expect(screen.getAllByText('In your file: empty')).toHaveLength(2);
  });

  it.each([
    ['IMPORT_FAILED', 'The upload stopped part-way', /4 students were added and 1 row was skipped/, false],
    ['CSV_UNREADABLE', 'The upload could not run', /could not be read/, true],
  ])('says what an import that ended with %s left', async (code, title, words, again) => {
    api.get.mockResolvedValueOnce(run());
    api.get.mockResolvedValue(
      run({ checkOnly: false, runStatus: 4, error: { code } }, { importedRows: 4, skippedRows: 1 }),
    );
    await chosen();
    await press('Check file');
    await card('All 10 rows are ready');
    await press('Add 10 students');
    await card(title);
    expect(screen.getByText(words, { selector: 'p' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose another file' }) !== null).toBe(again);
  });
});

describe('a start the server does not take', () => {
  it('says why, and the next try is a new one', async () => {
    api.start.mockRejectedValueOnce(refused(409, 'IMPORT_ALREADY_RUNNING'));
    api.get.mockResolvedValue(run());
    await chosen();
    await press('Check file');
    expect(await banner()).toHaveTextContent('Another upload of this school is still running.');
    await press('Check file');
    await card('All 10 rows are ready');
    expect(keys()[0]).not.toBe(keys()[1]);
  });

  it('keeps the key of a try whose answer was lost, until a choice changes', async () => {
    api.start.mockRejectedValue(ApiError.network(new TypeError('offline')));
    await chosen();
    await press('Check file');
    await banner();
    await press('Check file');
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(2));
    expect(keys()[1]).toBe(keys()[0]);

    await userEvent.selectOptions(year(), 'y2');
    expect(noBanner()).toEqual([]);
    await press('Check file');
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(3));
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  it('keeps what the check found when adding the rows is refused', async () => {
    api.start.mockResolvedValueOnce({ importId: 'run0' });
    api.start.mockRejectedValueOnce(refused(422, 'YEAR_NOT_ACTIVE'));
    await checked(run(), 'All 10 rows are ready');
    await press('Add 10 students');
    expect(await banner()).toHaveTextContent('This academic year is not active.');
    expect(screen.getByRole('button', { name: 'Add 10 students' })).toBeEnabled();
  });

  it('says that the file is not ready, until another is chosen', async () => {
    api.start.mockRejectedValue(refused(409, 'FILE_NOT_READY'));
    await chosen();
    await press('Check file');
    expect(await banner()).toHaveTextContent(inEnglish('errorImportFileNotReady'));

    await choose(csv('corrected.csv'));
    await waitFor(() => expect(checkButton()).toBeEnabled());
    expect(noBanner()).toEqual([]);
  });

  it('names the second run as adding, not checking', async () => {
    api.get.mockResolvedValueOnce(run());
    api.get.mockResolvedValue(run({ checkOnly: false, runStatus: 1 }));
    await chosen();
    await press('Check file');
    await card('All 10 rows are ready');

    await press('Add 10 students');

    expect(await card(inEnglish('importAddingStudentsTitle'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('importStudentsLeave'))).toBeInTheDocument();
  });

  it('holds the choices while the check is on its way', async () => {
    api.start.mockReturnValue(new Promise(() => {}));
    await chosen();
    await press('Check file');

    await waitFor(() => expect(checkButton()).toHaveAttribute('aria-busy', 'true'));
    expect(year()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Change file' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Remove file' })).toBeDisabled();
  });

  it('holds what was found while the rows are on their way', async () => {
    api.start.mockResolvedValueOnce({ importId: 'run0' });
    api.start.mockReturnValue(new Promise(() => {}));
    await checked(run(), 'All 10 rows are ready');
    await press('Add 10 students');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add 10 students' })).toHaveAttribute('aria-busy', 'true'),
    );
    expect(screen.getByRole('button', { name: 'Choose another file' })).toBeDisabled();
  });

  it('says in its own words that what it was started for is gone', async () => {
    api.start.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await chosen();
    await press('Check file');

    expect(await banner()).toHaveTextContent(inEnglish('errorImportNotFound'));
  });

  it('says that the school is gone when a later read of its years finds none', async () => {
    await chosen();
    years.mockRejectedValue(refused(404, 'NOT_FOUND'));

    await act(async () => {
      await queryClient.invalidateQueries();
      await new Promise((resolve) => setTimeout(resolve));
    });

    expect(await banner()).toHaveTextContent('This Institution could not be found.');
    expect(screen.queryByRole('button', { name: 'Check file' })).not.toBeInTheDocument();
  });

  it('waits for a year when none is the current one', async () => {
    years.mockResolvedValue(YEARS.map((one) => ({ ...one, isCurrent: false })));
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv());
    await screen.findByText('students.csv · 16 B');

    expect(year().value).toBe('');
    expect(checkButton()).toBeDisabled();
    await userEvent.selectOptions(year(), 'y2');
    await waitFor(() => expect(checkButton()).toBeEnabled());
  });

  it('keeps the form when the years cannot be read again', async () => {
    await chosen();
    years.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

    // What a read settles to is told to the screen on the next tick.
    await act(async () => {
      await queryClient.invalidateQueries();
      await new Promise((resolve) => setTimeout(resolve));
    });

    expect(year().value).toBe('y1');
    expect(checkButton()).toBeEnabled();
  });

  it.each(['UPLOAD_NOT_FOUND', 'UPLOAD_FAILED'])('offers to send the file again after %s', async (code) => {
    upload.mockRejectedValueOnce(refused(422, code));
    show();
    await screen.findByRole('button', { name: 'Check file' });
    await choose(csv());

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(checkButton()).toBeEnabled());
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it('sends one start for a double click', async () => {
    api.start.mockReturnValue(new Promise(() => {}));
    await chosen();
    await userEvent.dblClick(checkButton());
    expect(api.start).toHaveBeenCalledTimes(1);
  });
});

describe('what a check found', () => {
  it('offers nothing to add when the run failed, whatever it counted', async () => {
    await checked(
      run({ runStatus: 4, error: { code: 'CSV_UNREADABLE' } }, { importedRows: 3 }),
      'The file could not be checked',
    );

    expect(screen.queryByRole('button', { name: /^Add / })).not.toBeInTheDocument();
  });

  it('says nothing about more rows when every refused one is listed', async () => {
    await checked(
      run({}, { importedRows: 9, skippedRows: 1, rowErrors: [mistake(2, 'Name', null)] }),
      '9 rows are ready, 1 has a mistake',
    );

    expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument();
  });

  it('marks what the file holds, not the same word in the sentence around it', async () => {
    await checked(
      run({}, { importedRows: 9, skippedRows: 1, rowErrors: [mistake(2, 'Class', 'file')] }),
      '9 rows are ready, 1 has a mistake',
    );

    const held = screen.getByText('file', { selector: 'strong' });
    expect(held.parentElement).toHaveTextContent('In your file: file');
    expect(held.previousSibling).toHaveTextContent('In your file:');
  });
});

describe('the imports API', () => {
  it('reads the sample as a file, starts with the key and reads a run', async () => {
    const client = { file: vi.fn(), data: vi.fn() };
    const calls = createImportsApi(client as never);
    await calls.sample('students');
    await calls.start(
      { institutionId: 'i1', importType: 1, fileId: 'f1', academicYearId: 'y1', checkOnly: true },
      'key-1',
    );
    await calls.get('run/1');
    expect(client.file).toHaveBeenCalledWith('imports/templates/students');
    expect(client.data.mock.calls).toEqual([
      [
        'imports',
        {
          method: 'POST',
          body: { institutionId: 'i1', importType: 1, fileId: 'f1', academicYearId: 'y1', checkOnly: true },
          idempotencyKey: 'key-1',
        },
      ],
      ['imports/run%2F1'],
    ]);
  });
});
