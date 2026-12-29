import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import type { ImportRun } from '../imports/types';
import { StaffImportScreen } from './staff-import-screen';

// The steps of an upload are tested with the students' (`student-import.test.tsx`): here is what staff change.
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
const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } } } }),
}));

function run(checkOnly: boolean, importedRows: number, skippedRows: number): ImportRun {
  return {
    id: 'run1',
    checkOnly,
    runStatus: 3,
    error: null,
    result: {
      totalRows: importedRows + skippedRows,
      processedRows: importedRows + skippedRows,
      importedRows,
      skippedRows,
      overCapacity: false,
      rowErrors: [],
    },
  };
}

let queryClient: QueryClient;

function show(query = 'institution=i1') {
  window.history.replaceState(null, '', `/school/staff/import?${query}`);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <StaffImportScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const checkButton = () => screen.getByRole('button', { name: inEnglish('importCheck') });
const card = (name: string) => screen.findByRole('heading', { level: 2, name });
const choose = () =>
  userEvent.upload(
    screen.getByLabelText(inEnglish('filesChooseCsv')),
    new File(['Name,Email\n'], 'staff.csv', { type: 'text/csv' }),
  );

beforeEach(() => {
  vi.resetAllMocks();
  signedIn.roleCode = 3;
  upload.mockResolvedValue({ id: 'f1' });
  // Each start is a run of its own.
  let runs = 0;
  api.start.mockImplementation(async () => ({ importId: `run${++runs}` }));
});

describe('uploading staff from a file', () => {
  it('says what goes in each column and asks for no academic year', async () => {
    show();

    expect(screen.getByRole('heading', { level: 1, name: 'Upload staff' })).toBeInTheDocument();
    const guide = await card(inEnglish('importGuideTitle'));
    const columns = within(guide.parentElement!)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(columns).toEqual(
      [
        ['Name', 'importRequired', 'importColStaffName'],
        ['Email', 'importRequired', 'importColEmail'],
        ['Phone', 'importRequired', 'importColPhone'],
        ['Category', 'importRequired', 'importColCategory'],
        ['Designation', 'importOptional', 'importColDesignation'],
        ['EmployeeID', 'importOptional', 'importColEmployeeId'],
        ['Gender', 'importOptional', 'importColGender'],
        ['JoiningDate', 'importOptional', 'importColJoiningDate'],
        ['EmploymentType', 'importOptional', 'importColEmploymentType'],
      ].map(
        ([name, chip, help]) =>
          `${name}${inEnglish(chip as 'importRequired')}${inEnglish(help as 'importColEmail')}`,
      ),
    );
    expect(screen.queryByLabelText(/Academic year/)).not.toBeInTheDocument();
    expect(years).not.toHaveBeenCalled();
    expect(checkButton()).toBeDisabled();
  });

  it('hands over the staff sample', async () => {
    const file = new Blob(['Name,Email\r\n']);
    api.sample.mockResolvedValue(file);
    show();

    await press(inEnglish('importDownloadSample'));

    await waitFor(() => expect(saved).toHaveBeenCalledWith(file, 'staff-sample.csv'));
    expect(api.sample).toHaveBeenCalledWith('staff');
  });

  it('checks the file and adds the staff, naming no year, then reads the staff again', async () => {
    api.get.mockResolvedValueOnce(run(true, 3, 0)).mockResolvedValueOnce(run(false, 3, 0));
    show('q=me&institution=i1');
    await choose();
    await waitFor(() => expect(checkButton()).toBeEnabled());
    const read = vi.spyOn(QueryClient.prototype, 'invalidateQueries');

    await press(inEnglish('importCheck'));
    await card('All 3 rows are ready');
    expect(api.start).toHaveBeenLastCalledWith(
      { institutionId: 'i1', importType: 2, fileId: 'f1', checkOnly: true },
      expect.any(String),
    );
    expect(api.start.mock.lastCall![0]).not.toHaveProperty('academicYearId');
    await press('Add 3 staff');
    await card(inEnglish('importDoneTitle'));

    expect(api.start.mock.lastCall![0]).toStrictEqual({
      institutionId: 'i1',
      importType: 2,
      fileId: 'f1',
      checkOnly: false,
    });
    expect(screen.getByText('3 staff added, 0 rows skipped', { selector: 'p' })).toBeInTheDocument();
    // When it started and when it ended.
    expect(read.mock.calls.map(([filter]) => filter?.queryKey)).toEqual([
      ['school', 'staff'],
      ['school', 'staff'],
    ]);
    read.mockRestore();
    // The list as it was, from the trail and from Done.
    expect(screen.getByRole('link', { name: inEnglish('staffTitle') })).toHaveAttribute(
      'href',
      '/school/staff',
    );
    expect(screen.getByRole('link', { name: inEnglish('importDoneAction') })).toHaveAttribute(
      'href',
      '/school/staff?q=me',
    );
  });

  it('is for Owners and Institution Admins', () => {
    signedIn.roleCode = 4;
    show();

    expect(screen.queryByRole('button', { name: inEnglish('importCheck') })).not.toBeInTheDocument();
  });
});
