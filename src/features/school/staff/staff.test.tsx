import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as ClientModule from '@/lib/api/client';
import type { ApiClient } from '@/lib/api/client';
import type { RoleContext } from '@/lib/auth/auth-api';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { OwnRecordScreen } from './own-record-screen';
import { createStaffApi } from './staff-api';
import { member, summary } from '@/test/staff';
import { StaffMemberScreen } from './staff-member-screen';
import { StaffScreen } from './staff-screen';
import type { StaffDocument, StaffSummary } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  deactivate: vi.fn(),
  block: vi.fn(),
  setPhoto: vi.fn(),
  setAadhaar: vi.fn(),
  revealAadhaar: vi.fn(),
  documents: vi.fn(),
  attachDocument: vi.fn(),
  removeDocument: vi.fn(),
  setSubjects: vi.fn(),
  setInstitutions: vi.fn(),
  teaching: vi.fn(),
}));
vi.mock('./staff-api', async (original) => ({ ...(await original<object>()), staffApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

const subjects = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../subjects/subjects-api', () => ({ subjectsApi: subjects }));

// The class teacher and the teaching cards are tested on their own; here they find no academic years.
const years = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));
vi.mock('../classes/classes-api', () => ({ classesApi: { list: () => Promise.resolve([]) } }));

const masters = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: masters } }));

const upload = vi.hoisted(() => vi.fn());
const uploadDocument = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-picture', () => ({ uploadPhoto: upload, uploadDocument }));
const fileLink = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/use-file-link', () => ({
  fileLink,
  useFileLink: (fileId: string | null) => (fileId ? `https://store.test/${fileId}` : undefined),
}));
const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));

vi.mock('@/lib/api/client', async (original) => ({
  ...(await original<typeof ClientModule>()),
  api: { data: vi.fn() },
}));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ role: {} as Partial<RoleContext> }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { societyId: 's1', ...signedIn.role } } } }),
}));

const admin = { roleCode: 3 };
const owner = { roleCode: 2 };
const teacher = { roleCode: 4, staffMemberId: 'm1' };

const page = (items: StaffSummary[]) => ({
  items,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
});

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

function show(
  screenOf: 'list' | 'one' | 'own' = 'list',
  {
    id = 'm1',
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  }: { id?: string; queryClient?: QueryClient } = {},
) {
  if (screenOf === 'one') window.history.replaceState(null, '', `/school/staff/view?id=${id}`);
  const view = render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          {screenOf === 'list' ? (
            <StaffScreen />
          ) : screenOf === 'one' ? (
            <StaffMemberScreen />
          ) : (
            <OwnRecordScreen />
          )}
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return {
    unmount: view.unmount,
    // What a read settles to is told to the screen on the next tick.
    reread: () =>
      act(async () => {
        await queryClient.invalidateQueries();
        await new Promise((resolve) => setTimeout(resolve));
      }),
  };
}

const table = () => screen.findByRole('table', { name: 'Teachers / Staff' });
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const opened = () => screen.findByRole('heading', { level: 1, name: 'Meera Nair' });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const confirm = (name: string) => userEvent.click(within(dialog()).getByRole('button', { name }));
/** What a label says beside it, or null while the row is not shown. */
const detail = (label: string) =>
  screen.queryByText(label, { selector: 'dt' })?.nextElementSibling?.textContent ?? null;

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/school/staff');
  signedIn.role = admin;
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  masters.mockImplementation(async ({ type }: { type: string }) => {
    if (type === 'designations') return [{ id: 'd1', name: 'Senior Teacher' }];
    if (type === 'class-categories') return [{ id: 'cat1', name: 'High School' }];
    if (type === 'countries') return [{ id: 'in', name: 'India' }];
    if (type === 'states') return [{ id: 'ka', name: 'Karnataka' }];
    return [{ id: 'blr', name: 'Bengaluru' }];
  });
  api.list.mockResolvedValue(page([summary()]));
  api.get.mockResolvedValue(member());
  api.documents.mockResolvedValue([]);
  subjects.list.mockResolvedValue([]);
  years.list.mockResolvedValue([]);
});

describe('the staff list', () => {
  it('lists the staff with their designation and category', async () => {
    api.list.mockResolvedValue(
      page([
        summary(),
        summary({
          id: 'm2',
          firstName: 'Ravi',
          lastName: null,
          employeeCode: null,
          designationId: null,
          classCategoryId: 'hidden',
          isBlocked: true,
        }),
      ]),
    );
    show();
    await table();
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Senior Teacher'));
    expect(rows()[0]).toHaveTextContent('Meera Nair');
    expect(rows()[0]).toHaveTextContent('T-12');
    expect(rows()[0]).toHaveTextContent('High School');
    expect(rows()[0]).not.toHaveTextContent('Blocked');
    // What is not given, or no longer listed, is a dash.
    expect(rows()[1]).toHaveTextContent('Blocked');
    expect(within(rows()[1]!).getAllByText('—')).toHaveLength(3);
    expect(screen.getByText('2 staff')).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith({ institutionId: 'i1', page: 1, limit: 20, q: '' });
  });

  it('opens a staff member', async () => {
    show();
    await table();
    await userEvent.click(within(rows()[0]!).getByRole('button'));
    expect(router.push).toHaveBeenCalledWith('/school/staff/view?id=m1');
  });

  it('says when nobody is listed, and when nobody matches', async () => {
    api.list.mockResolvedValue(page([]));
    show();
    expect(await screen.findByText('No staff yet')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or ID' }), 'zz');
    expect(await screen.findByText('No staff match "zz"')).toBeInTheDocument();
    expect(screen.getByText('Check the spelling, or search by Employee ID.')).toBeInTheDocument();
  });

  it('says so when the Institution is no longer theirs', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(
      await screen.findByText('This Institution could not be found. It may have been deactivated.'),
    ).toBeInTheDocument();
  });

  it('is not a teacher’s page', () => {
    signedIn.role = teacher;
    show();
    expect(screen.getByRole('heading', { name: "You don't have access to this." })).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('a staff profile', () => {
  it('shows who they are, how to reach them, their work, education and contacts', async () => {
    show('one');
    await opened();
    await waitFor(() => expect(detail('Designation')).toBe('Senior Teacher'));
    expect(detail('Employee ID')).toBe('T-12');
    expect(detail('Category')).toBe('High School');
    expect(detail('Gender')).toBe('Female');
    expect(detail('Date of birth')).toBe('17-05-1990');
    expect(detail('Blood group')).toBe('O+');
    expect(detail('Nationality')).toBe('Indian');
    expect(detail('Email')).toBe('meera@staff.test');
    expect(detail('Mobile')).toBe('+91 9000000011');
    expect(detail('Alternate number')).toBe('9000000012');
    await waitFor(() => expect(detail('Address')).toBe('4 Lake Road\nBengaluru, Karnataka, India\n560002'));
    expect(detail('Employment type')).toBe('Contract');
    expect(detail('Joining date')).toBe('01-06-2020');
    expect(detail('Resignation date')).toBe('31-03-2027');
    expect(screen.getByText('Bachelor · Mathematics · Mysore College · 2012')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'M.Sc' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Arun (Brother)' })).toBeInTheDocument();
    expect(screen.getByText('+91 9000000013 · 9000000014')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Latha' })).toBeInTheDocument();
    expect(screen.getAllByText('Primary')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Teachers / Staff' })).toHaveAttribute('href', '/school/staff');
    expect(api.get).toHaveBeenCalledWith('m1');
  });

  it('leaves out what is not given', async () => {
    api.get.mockResolvedValue(
      member({
        employmentType: null,
        joiningDate: null,
        resignationDate: null,
        educations: [],
        emergencyContacts: [],
      }),
    );
    show('one');
    await opened();
    for (const title of ['Employment', 'Education', 'Emergency contacts']) {
      expect(screen.queryByRole('heading', { name: title })).not.toBeInTheDocument();
    }
  });

  it.each([
    [404, 'NOT_FOUND', 'This staff member could not be found. They may have been deactivated.'],
    [500, 'INTERNAL', /went wrong/],
  ])('says why %d %s shows nobody', async (status, code, copy) => {
    api.get.mockRejectedValue(refused(status, code));
    show('one');
    expect(await screen.findByText(copy)).toBeInTheDocument();
  });

  it('sends a photo and sets it', async () => {
    upload.mockResolvedValue('f7');
    api.setPhoto.mockResolvedValue(member({ photoFileId: 'f7' }));
    show('one');
    await opened();
    const picture = new File(['x'], 'me.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Staff photo'), picture);
    await waitFor(() => expect(api.setPhoto).toHaveBeenCalledExactlyOnceWith('m1', 'f7'));
    expect(upload).toHaveBeenCalledWith({ purpose: 4, institutionId: 'i1' }, picture);
  });

  it('takes the photo off', async () => {
    api.get.mockResolvedValue(member({ photoFileId: 'f1' }));
    api.setPhoto.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show('one');
    await opened();
    await press('Remove photo');
    await waitFor(() => expect(api.setPhoto).toHaveBeenCalledWith('m1', null));
    expect(upload).not.toHaveBeenCalled();
    expect(
      await screen.findByText('This staff member could not be found. They may have been deactivated.'),
    ).toBeInTheDocument();
  });

  it('offers to change a photo there is, and says nothing of uploading while it is taken off', async () => {
    api.get.mockResolvedValue(member({ photoFileId: 'f1' }));
    api.setPhoto.mockReturnValue(new Promise(() => {}));
    show('one');
    await opened();
    expect(screen.getByRole('button', { name: 'Change photo' })).toBeInTheDocument();

    await press('Remove photo');

    await waitFor(() => expect(api.setPhoto).toHaveBeenCalledWith('m1', null));
    expect(screen.queryByText('Uploading photo')).not.toBeInTheDocument();
  });

  it('marks the primary contact and no other', async () => {
    show('one');
    await opened();
    const contact = (name: RegExp) => screen.getByRole('heading', { level: 3, name }).closest('li')!;
    expect(contact(/^Arun/)).toHaveTextContent('Primary');
    expect(contact(/^Latha/)).not.toHaveTextContent('Primary');
  });

  it('keeps the record, with a warning, when reading it again fails', async () => {
    const { reread } = show('one');
    await opened();
    api.get.mockRejectedValue(refused(500, 'INTERNAL'));

    await reread();

    expect(screen.getByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Meera Nair' })).toBeInTheDocument();
  });

  it('does not show one member while the next is read', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = show('one', { queryClient });
    await opened();
    first.unmount();
    api.get.mockReturnValue(new Promise(() => {}));

    show('one', { id: 'm2', queryClient });

    expect(screen.queryByRole('heading', { name: 'Meera Nair' })).not.toBeInTheDocument();
  });

  it('blocks their access after asking, and offers to restore it', async () => {
    api.block.mockResolvedValue(member({ isBlocked: true }));
    show('one');
    await opened();
    expect(screen.getByText('They can use the app as staff.')).toBeInTheDocument();
    await press('Block access');
    expect(dialog()).toHaveTextContent('Block Meera Nair?');
    api.get.mockResolvedValue(member({ isBlocked: true }));
    await confirm('Block access');
    expect(await screen.findByText('Meera Nair blocked')).toBeInTheDocument();
    expect(api.block).toHaveBeenCalledExactlyOnceWith('m1', true);
    expect(await screen.findByRole('button', { name: 'Unblock access' })).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
  });

  it.each([
    [403, 'FORBIDDEN', 'Only the Society Owner can change the access of an Institution Admin.'],
    [409, 'INVALID_STATE', 'Their access is already as you asked. The screen is up to date now.'],
    [409, 'CANNOT_ACT_ON_SELF', "You can't do this to your own record."],
  ])('says why %d %s refused a block', async (status, code, copy) => {
    api.block.mockRejectedValue(refused(status, code));
    show('one');
    await opened();
    await press('Block access');
    await confirm('Block access');
    expect(await screen.findByText(copy)).toBeInTheDocument();
  });

  it('deactivates after saying what goes with it, and returns to the list', async () => {
    api.deactivate.mockResolvedValue({ id: 'm1', status: 0 });
    show('one');
    await opened();
    await press('Deactivate');
    expect(dialog()).toHaveTextContent('Deactivate Meera Nair?');
    expect(dialog()).toHaveTextContent('any Admin Access they hold is taken away');
    // The record can still be read once deactivated; the page is read again before the change is reported done.
    api.get.mockResolvedValue(member({ status: 0 }));
    await confirm('Deactivate');
    expect(await screen.findByText('Meera Nair deactivated')).toBeInTheDocument();
    expect(api.deactivate).toHaveBeenCalledExactlyOnceWith('m1');
    expect(router.push).toHaveBeenCalledWith('/school/staff');
  });

  it('has no class teacher or teaching for a deactivated member', async () => {
    api.get.mockResolvedValue(member({ status: 0 }));
    show('one');
    await opened();

    expect(screen.queryByRole('heading', { name: inEnglish('staffClassTeacherTitle') })).toBeNull();
    expect(screen.queryByRole('heading', { name: inEnglish('staffTeachingTitle') })).toBeNull();
  });

  it('says why the caller’s own record is not deactivated', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'CANNOT_ACT_ON_SELF'));
    show('one');
    await opened();
    await press('Deactivate');
    await confirm('Deactivate');
    expect(await within(dialog()).findByText("You can't do this to your own record.")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    await confirm('Cancel');
    await press('Deactivate');
    expect(within(dialog()).queryByText("You can't do this to your own record.")).not.toBeInTheDocument();
  });

  it('keeps the keyboard when the dialog is closed over a member who turns out to be deactivated', async () => {
    api.deactivate.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show('one');
    await opened();
    await press('Deactivate');
    api.get.mockResolvedValue(member({ status: 0 }));
    await confirm('Deactivate');
    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    // The button that opened the dialog is gone from the page behind it.
    await confirm('Cancel');
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('offers nothing to change of a deactivated one, and keeps the keyboard when the buttons go', async () => {
    const view = show('one');
    await opened();
    screen.getByRole('button', { name: 'Block access' }).focus();
    api.get.mockResolvedValue(member({ status: 0, photoFileId: 'f1' }));
    await view.reread();
    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    for (const name of ['Block access', 'Deactivate', 'Remove photo']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByLabelText('Staff photo')).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('is not a teacher’s page', () => {
    signedIn.role = teacher;
    show('one');
    expect(screen.getByRole('heading', { name: "You don't have access to this." })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe('the staff member’s Aadhaar number', () => {
  const masked = { aadhaarMasked: 'XXXX XXXX 1234' };
  const type = (label: RegExp, value: string) =>
    userEvent.type(within(dialog()).getByLabelText(label), value);

  beforeEach(() => api.get.mockResolvedValue(member(masked)));

  it('is shown masked, and set under the name the API gives it', async () => {
    show('one');
    await opened();
    expect(screen.getByText('XXXX XXXX 1234')).toBeInTheDocument();
    await press('Change number');
    await type(/^Aadhaar number/, '2345 6789 0123');
    await confirm('Save number');

    expect(await screen.findByText('Aadhaar number saved')).toBeInTheDocument();
    expect(api.setAadhaar).toHaveBeenCalledExactlyOnceWith('m1', '234567890123');
  });

  it('says when another record of the Society holds it', async () => {
    api.setAadhaar.mockRejectedValue(refused(409, 'AADHAAR_EXISTS_IN_SOCIETY'));
    show('one');
    await opened();
    await press('Change number');
    await type(/^Aadhaar number/, '234567890123');
    await confirm('Save number');

    expect(
      await within(dialog()).findByText(
        'This Aadhaar number is already recorded for someone in this Society.',
      ),
    ).toBeInTheDocument();
  });

  it('comes before the access card, with Deactivate last of all', async () => {
    show('one');
    await opened();
    const [change, block, deactivate] = ['Change number', 'Block access', 'Deactivate'].map((name) =>
      screen.getByRole('button', { name }),
    );
    const before = (one: Node, other: Node) =>
      (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(before(change!, block!)).toBe(true);
    expect(before(block!, deactivate!)).toBe(true);
  });

  it('says a refusal of the number under its field', async () => {
    api.setAadhaar.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'x', null, [
        { field: 'aadhaar', code: 'INVALID_VALUE', message: 'Not a number we take.' },
      ]),
    );
    show('one');
    await opened();
    await press('Change number');
    await type(/^Aadhaar number/, '234567890123');
    await confirm('Save number');

    await waitFor(() =>
      expect(within(dialog()).getByLabelText(/^Aadhaar number/)).toHaveAccessibleDescription(
        /Not a number we take\./,
      ),
    );
    expect(within(dialog()).queryByText(/VALIDATION_FAILED/)).not.toBeInTheDocument();
  });

  it('says that no number is held, when another cleared it', async () => {
    api.revealAadhaar.mockRejectedValue(refused(404, 'NOT_SET'));
    show('one');
    await opened();
    await press('Show full number');
    await type(/^Reason/, 'Checking the record');
    await confirm('Show number');

    expect(await within(dialog()).findByText(inEnglish('errorAadhaarNotSet'))).toBeInTheDocument();
  });

  it('is cleared after asking', async () => {
    show('one');
    await opened();
    await press('Clear number');
    expect(dialog()).toHaveTextContent('Clear the Aadhaar number of Meera Nair?');
    api.get.mockResolvedValue(member({ aadhaarMasked: null }));
    await confirm('Clear number');

    expect(await screen.findByText('Aadhaar number cleared')).toBeInTheDocument();
    expect(api.setAadhaar).toHaveBeenCalledExactlyOnceWith('m1', null);
    await screen.findByRole('button', { name: 'Set number' });
    await waitFor(() =>
      expect(screen.getByRole('group', { name: 'Aadhaar number' }).parentElement).toHaveFocus(),
    );
  });

  it('is shown whole for a reason, of a deactivated member too, who keeps it as it is', async () => {
    api.get.mockResolvedValue(member({ ...masked, status: 0 }));
    api.revealAadhaar.mockResolvedValue('234567890123');
    show('one');
    await opened();
    expect(screen.queryByRole('button', { name: 'Change number' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear number' })).not.toBeInTheDocument();
    await press('Show full number');
    await type(/^Reason/, 'Needed for the transfer');
    await confirm('Show number');

    expect(await screen.findByText('2345 6789 0123')).toBeInTheDocument();
    expect(api.revealAadhaar).toHaveBeenCalledExactlyOnceWith('m1', 'Needed for the transfer');
    await confirm('Done');
    await waitFor(() => expect(screen.queryByText('2345 6789 0123')).not.toBeInTheDocument());
  });

  it('says why it is not shown', async () => {
    api.revealAadhaar.mockRejectedValue(refused(429, 'REVEAL_LIMIT'));
    show('one');
    await opened();
    await press('Show full number');
    await type(/^Reason/, 'Needed for the transfer');
    await confirm('Show number');

    expect(await within(dialog()).findByText(/today's limit of ten reveals/)).toBeInTheDocument();
  });
});

const appointment: StaffDocument = {
  id: 'doc1',
  title: 'Appointment letter',
  file: { id: 'f1', contentType: 'application/pdf', sizeBytes: 2048, fileName: 'letter.pdf' },
  // Early on the 2nd in India, still the 1st in UTC.
  createdAt: '2026-06-01T20:00:00Z',
};
const photocopy: StaffDocument = {
  id: 'doc2',
  title: 'Degree',
  file: { id: 'f2', contentType: 'image/jpeg', sizeBytes: 1024, fileName: null },
  createdAt: '2026-05-10T06:00:00Z',
};
const pdf = () => new File(['x'], 'letter.pdf', { type: 'application/pdf' });
const listed = () => screen.findByRole('heading', { level: 3, name: 'Appointment letter' });
const choose = (file: File = pdf()) => userEvent.upload(screen.getByLabelText('Choose a file'), file);
const title = () => screen.getByRole('textbox', { name: /Title/ });
const attach = () => press('Add document');

describe('the documents of a staff member', () => {
  it('lists them with their file and the day in India they were added', async () => {
    api.documents.mockResolvedValue([appointment, photocopy]);
    show('one');
    await listed();
    expect(api.documents).toHaveBeenCalledWith('m1');
    expect(screen.getByText(/letter\.pdf · 2 KB/)).toBeInTheDocument();
    expect(screen.getByText('Added 02-06-2026')).toBeInTheDocument();
    expect(screen.getByText('1 KB')).toBeInTheDocument();
    // A picture can be looked at here; a PDF only saved.
    expect(screen.getByRole('button', { name: 'View Degree' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View Appointment letter' })).not.toBeInTheDocument();
  });

  it('says when there are none, and reads them again after a failure', async () => {
    api.documents.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    show('one');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No documents yet.')).toBeInTheDocument();
    // The button that was pressed is gone: the keyboard is on the list.
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('saves one through a link asked for then, and says why when it cannot', async () => {
    api.documents.mockResolvedValue([appointment]);
    fileLink.mockRejectedValueOnce(refused(404, 'NOT_FOUND'));
    fileLink.mockResolvedValue({ url: 'https://store.test/signed' });
    show('one');
    await listed();
    await press('Download Appointment letter');
    expect(await screen.findByText(/could not be found\. It may have been removed\./)).toBeInTheDocument();
    expect(openDownload).not.toHaveBeenCalled();
    await press('Download Appointment letter');
    await waitFor(() => expect(openDownload).toHaveBeenCalledWith('https://store.test/signed'));
    expect(fileLink).toHaveBeenLastCalledWith('f1');
  });

  it('shows a picture in a window, and says so when it cannot be drawn', async () => {
    api.documents.mockResolvedValue([photocopy]);
    fileLink.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    fileLink.mockResolvedValue({ url: 'https://store.test/degree' });
    show('one');
    await userEvent.click(await screen.findByRole('button', { name: 'View Degree' }));
    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Try again' }));
    const picture = await within(dialog()).findByRole('img', { name: 'Degree' });
    await waitFor(() => expect(dialog()).toContainElement(document.activeElement as HTMLElement));
    expect(picture).toHaveAttribute('src', 'https://store.test/degree');
    fireEvent.error(picture);
    expect(within(dialog()).getByText("This file can't be shown here")).toBeInTheDocument();
    await confirm('Close');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends the chosen file at once, and adds the document with its title', async () => {
    uploadDocument.mockResolvedValue('f9');
    api.attachDocument.mockResolvedValue(appointment);
    show('one');
    await screen.findByText('No documents yet.');
    await attach();
    expect(screen.getAllByText('This field is required.')).toHaveLength(2);
    expect(api.attachDocument).not.toHaveBeenCalled();

    await choose();
    expect(uploadDocument).toHaveBeenCalledWith({ purpose: 6, institutionId: 'i1' }, expect.any(File));
    expect(screen.getByText(/letter\.pdf/)).toBeInTheDocument();
    await userEvent.type(title(), '  Appointment letter ');
    expect(screen.queryByText('This field is required.')).not.toBeInTheDocument();
    api.documents.mockResolvedValue([appointment]);
    await attach();
    expect(await screen.findByText('Appointment letter added')).toBeInTheDocument();
    expect(api.attachDocument).toHaveBeenCalledWith('m1', { title: 'Appointment letter', fileId: 'f9' });
    expect(await listed()).toBeInTheDocument();
    // The form is empty for the next one.
    expect(title()).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Choose a file' })).toBeInTheDocument();
  });

  it('waits for the file to arrive before it adds anything', async () => {
    uploadDocument.mockReturnValue(new Promise(() => {}));
    show('one');
    await screen.findByText('No documents yet.');
    await userEvent.type(title(), 'Letter');
    await choose();
    await attach();
    expect(api.attachDocument).not.toHaveBeenCalled();
    expect(screen.queryByText('This field is required.')).not.toBeInTheDocument();
  });

  it('puts the keyboard on the file button when no file is chosen, with why tied to it', async () => {
    show('one');
    await screen.findByText('No documents yet.');
    await userEvent.type(title(), 'Letter');
    await attach();

    const chooser = screen.getByRole('button', { name: 'Choose a file' });
    await waitFor(() => expect(chooser).toHaveFocus());
    expect(chooser).toHaveAccessibleDescription('This field is required.');
    expect(chooser).toHaveAttribute('aria-invalid', 'true');
  });

  it('says in the app’s words that the file cannot be attached, under it', async () => {
    uploadDocument.mockResolvedValue('f9');
    api.attachDocument.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'Some fields are not valid.', null, [
        { field: 'fileId', code: 'INVALID_VALUE', message: 'This file cannot be used here.' },
      ]),
    );
    show('one');
    await screen.findByText('No documents yet.');
    await userEvent.type(title(), 'Letter');
    await choose();
    await attach();

    const chooser = screen.getByRole('button', { name: 'Change file' });
    await waitFor(() => expect(chooser).toHaveAccessibleDescription(inEnglish('errorDocumentInvalid')));
    expect(screen.queryByText('Some fields are not valid.')).not.toBeInTheDocument();
  });

  it('keeps the form after a refusal, and says why', async () => {
    uploadDocument.mockResolvedValue('f9');
    api.attachDocument.mockRejectedValue(refused(409, 'DUPLICATE'));
    show('one');
    await screen.findByText('No documents yet.');
    await userEvent.type(title(), 'Letter');
    await choose();
    await attach();
    expect(await screen.findByText('This file is attached already.')).toBeInTheDocument();
    expect(title()).toHaveValue('Letter');
    // Another file takes the refusal away.
    await choose(new File(['y'], 'other.pdf', { type: 'application/pdf' }));
    expect(screen.queryByText('This file is attached already.')).not.toBeInTheDocument();
  });

  it('removes one after asking, and leaves the keyboard on the list', async () => {
    api.documents.mockResolvedValue([appointment]);
    api.removeDocument.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    api.removeDocument.mockResolvedValue({ id: 'doc1', status: 0 });
    show('one');
    await listed();
    await press('Remove');
    expect(within(dialog()).getByText('Remove Appointment letter?')).toBeInTheDocument();
    await confirm('Remove');
    expect(await within(dialog()).findByRole('alert')).toBeInTheDocument();
    api.documents.mockResolvedValue([]);
    await confirm('Remove');
    expect(await screen.findByText('Appointment letter removed')).toBeInTheDocument();
    expect(api.removeDocument).toHaveBeenLastCalledWith('doc1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('No documents yet.')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('are only to be read once the member is deactivated', async () => {
    window.history.replaceState(null, '', '/school/staff/view?id=m1');
    api.get.mockResolvedValue(member({ status: 0 }));
    api.documents.mockResolvedValue([appointment]);
    show('one');
    await listed();
    expect(screen.getByRole('button', { name: 'Download Appointment letter' })).toBeInTheDocument();
    for (const name of ['Remove', 'Add document', 'Choose a file']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });
});

const SUBJECTS = [
  { id: 'su1', name: 'Drawing' },
  { id: 'su2', name: 'Mathematics' },
];

describe('the subjects they can teach', () => {
  const tick = (name: string) => userEvent.click(screen.getByRole('checkbox', { name }));
  const box = (name: string) => screen.findByRole('checkbox', { name });
  const saveButton = () => screen.getByRole('button', { name: 'Save subjects' });

  beforeEach(() => {
    subjects.list.mockResolvedValue(SUBJECTS);
    api.get.mockResolvedValue(member({ subjectIds: ['su1'] }));
  });

  it('are ticked as held, and saved when they change', async () => {
    api.setSubjects.mockResolvedValue(member({ subjectIds: ['su1', 'su2'] }));
    show('one');
    expect(await box('Drawing')).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Mathematics' })).not.toBeChecked();
    // Nothing is changed: nothing to save.
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    await tick('Mathematics');
    await tick('Mathematics');
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.submit(saveButton().closest('form')!);
    expect(api.setSubjects).not.toHaveBeenCalled();

    await tick('Mathematics');
    api.get.mockResolvedValue(member({ subjectIds: ['su1', 'su2'] }));
    await press('Save subjects');

    expect(await screen.findByText('Access saved')).toBeInTheDocument();
    expect(api.setSubjects).toHaveBeenCalledExactlyOnceWith('m1', ['su1', 'su2']);
    expect(screen.getByRole('checkbox', { name: 'Mathematics' })).toBeChecked();
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    expect(saveButton()).toHaveFocus();
  });

  it('show what was saved though reading the record again fails', async () => {
    api.setSubjects.mockResolvedValue(member({ subjectIds: [] }));
    show('one');
    await box('Drawing');
    await tick('Drawing');
    api.get.mockRejectedValue(refused(500, 'INTERNAL'));

    await press('Save subjects');

    await screen.findByText('Access saved');
    expect(screen.getByRole('checkbox', { name: 'Drawing' })).not.toBeChecked();
  });

  it('keep one that is no longer offered, to be kept or taken off', async () => {
    api.get.mockResolvedValue(member({ subjectIds: ['gone', 'su1'] }));
    api.setSubjects.mockResolvedValue(member({ subjectIds: ['su1'] }));
    show('one');
    const kept = await box(inEnglish('masterEntryKept'));
    expect(kept).toBeChecked();

    await userEvent.click(kept);
    // Still there to be ticked again until the change is saved.
    expect(screen.getByRole('checkbox', { name: inEnglish('masterEntryKept') })).not.toBeChecked();
    api.get.mockResolvedValue(member({ subjectIds: ['su1'] }));
    await press('Save subjects');

    await screen.findByText('Access saved');
    expect(api.setSubjects).toHaveBeenCalledWith('m1', ['su1']);
    expect(screen.queryByRole('checkbox', { name: inEnglish('masterEntryKept') })).not.toBeInTheDocument();
  });

  it('say why a change was refused, until another is made', async () => {
    api.setSubjects.mockRejectedValue(refused(409, 'SUBJECT_ASSIGNED'));
    show('one');
    await box('Drawing');
    await tick('Drawing');
    await press('Save subjects');

    expect(await screen.findByText(inEnglish('errorSubjectAssigned'))).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Drawing' })).not.toBeChecked();
    await tick('Mathematics');
    expect(screen.queryByText(inEnglish('errorSubjectAssigned'))).not.toBeInTheDocument();
  });

  it.each([
    ['NOT_FOUND', 404, 'errorStaffNotFound'],
    ['REFERENCE_INACTIVE', 422, 'errorReferenceInactive'],
  ] as const)('say in their own words why %s refused them', async (code, status, word) => {
    api.setSubjects.mockRejectedValue(refused(status, code));
    show('one');
    await box('Drawing');
    await tick('Mathematics');

    await press('Save subjects');

    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
  });

  it('are read again when a save is refused, so one gone meanwhile can be taken off', async () => {
    api.setSubjects.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show('one');
    await box('Drawing');
    await tick('Mathematics');
    subjects.list.mockResolvedValue([SUBJECTS[0]]);

    await press('Save subjects');

    const gone = await box(inEnglish('masterEntryKept'));
    expect(gone).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Mathematics' })).not.toBeInTheDocument();
  });

  it('count one swapped for another as a change', async () => {
    api.setSubjects.mockReturnValue(new Promise(() => {}));
    show('one');
    await box('Drawing');
    await tick('Drawing');
    await tick('Mathematics');
    expect(saveButton()).not.toHaveAttribute('aria-disabled', 'true');

    await press('Save subjects');

    expect(api.setSubjects).toHaveBeenCalledWith('m1', ['su2']);
  });

  it('keep what is on screen and say so when they cannot be read again', async () => {
    const { reread } = show('one');
    await box('Drawing');
    subjects.list.mockRejectedValue(refused(500, 'INTERNAL'));

    await reread();

    const card = screen.getByRole('heading', { name: 'Subjects they can teach' }).parentElement!;
    expect(within(card).getByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(within(card).getByRole('checkbox', { name: 'Drawing' })).toBeChecked();
  });

  it('leave the staff list to be read again after a save', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const list = ['school', 'staff', 'list', {}];
    queryClient.setQueryData(list, page([]));
    api.setSubjects.mockResolvedValue(member({ subjectIds: [] }));
    show('one', { queryClient });
    await box('Drawing');
    await tick('Drawing');

    await press('Save subjects');

    await screen.findByText('Access saved');
    expect(queryClient.getQueryState(list)?.isInvalidated).toBe(true);
  });

  it('are locked while they are sent', async () => {
    api.setSubjects.mockReturnValue(new Promise(() => {}));
    show('one');
    await box('Drawing');
    await tick('Mathematics');

    await press('Save subjects');

    expect(screen.getByRole('checkbox', { name: 'Drawing' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Mathematics' })).toBeDisabled();
    expect(saveButton()).toHaveAttribute('aria-busy', 'true');
  });

  it('take no more than fifty', async () => {
    const many = Array.from({ length: 51 }, (_, at) => ({ id: `s${at}`, name: `Subject ${at}` }));
    subjects.list.mockResolvedValue(many);
    api.get.mockResolvedValue(member({ subjectIds: many.slice(0, 50).map((one) => one.id) }));
    show('one');

    expect(await box('Subject 50')).toBeDisabled();
    // A ticked one can still be taken off, which makes room.
    await tick('Subject 0');
    expect(screen.getByRole('checkbox', { name: 'Subject 50' })).toBeEnabled();
  });

  it('say when the Society has none, and are read again after a failure', async () => {
    subjects.list.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    subjects.list.mockResolvedValue([]);
    api.get.mockResolvedValue(member());
    show('one');

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(inEnglish('staffAccessSubjectsEmpty'))).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('are not offered of a deactivated member', async () => {
    api.get.mockResolvedValue(member({ status: 0 }));
    signedIn.role = owner;
    show('one');
    await opened();

    expect(screen.queryByRole('heading', { name: 'Subjects they can teach' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Other Institutions' })).not.toBeInTheDocument();
  });
});

describe('the other Institutions they may see', () => {
  beforeEach(() => {
    signedIn.role = owner;
    institutions.list.mockResolvedValue([
      { id: 'i1', name: 'Sri Vidya High School' },
      { id: 'i2', name: 'Sri Vidya College' },
    ]);
  });

  it('are chosen by the Society Owner, out of all but the home one', async () => {
    api.setInstitutions.mockResolvedValue(member({ institutionIds: ['i2'] }));
    show('one');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Sri Vidya College' }));
    expect(screen.queryByRole('checkbox', { name: 'Sri Vidya High School' })).not.toBeInTheDocument();
    await press('Save Institutions');

    expect(await screen.findByText('Access saved')).toBeInTheDocument();
    expect(api.setInstitutions).toHaveBeenCalledExactlyOnceWith('m1', ['i2']);
  });

  it('say that Admin access stands in the way', async () => {
    api.get.mockResolvedValue(member({ institutionIds: ['i2'] }));
    api.setInstitutions.mockRejectedValue(refused(409, 'ADMIN_ACCESS_HELD'));
    show('one');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Sri Vidya College' }));
    await press('Save Institutions');

    expect(await screen.findByText(inEnglish('errorAdminAccessHeld'))).toBeInTheDocument();
  });

  it('are read again when a save is refused', async () => {
    api.setInstitutions.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show('one');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Sri Vidya College' }));
    institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);

    await press('Save Institutions');

    expect(await screen.findByRole('checkbox', { name: inEnglish('masterEntryKept') })).toBeChecked();
  });

  it('are not an Institution Admin’s to choose', async () => {
    signedIn.role = admin;
    show('one');
    await screen.findByRole('heading', { name: 'Subjects they can teach' });

    expect(screen.queryByRole('heading', { name: 'Other Institutions' })).not.toBeInTheDocument();
  });
});

describe('a teacher’s own record', () => {
  beforeEach(() => {
    signedIn.role = teacher;
  });

  it('shows their details, with the photo theirs to change and nothing else', async () => {
    upload.mockResolvedValue('f7');
    show('own');
    await opened();
    expect(detail('Email')).toBe('meera@staff.test');
    expect(api.get).toHaveBeenCalledWith('m1');
    expect(screen.getByLabelText('Staff photo')).toBeInTheDocument();
    for (const name of ['Block access', 'Deactivate']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByText(/Aadhaar/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/school/profile');
  });

  it('shows their documents to read', async () => {
    api.documents.mockResolvedValue([appointment]);
    show('own');
    await listed();
    expect(screen.getByRole('button', { name: 'Download Appointment letter' })).toBeInTheDocument();
    for (const name of ['Remove', 'Add document']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('says why it could not be read, and reads it again', async () => {
    api.get.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    show('own');
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await opened()).toBeInTheDocument();
  });

  it('is not an Admin’s page', () => {
    signedIn.role = admin;
    show('own');
    expect(screen.getByRole('heading', { name: "You don't have access to this." })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('says so for a teacher with no record named', () => {
    signedIn.role = { roleCode: 4 };
    show('own');
    expect(
      screen.getByText('This staff member could not be found. They may have been deactivated.'),
    ).toBeInTheDocument();
  });
});

describe('the staff API', () => {
  it('reads and writes staff', async () => {
    const request = vi.fn().mockResolvedValue({ data: [], meta: { totalItems: 0 } });
    const data = vi.fn().mockResolvedValue(null);
    const client = createStaffApi({ request, data } as unknown as ApiClient);

    await client.list({ institutionId: 'i1', page: 1, limit: 20, q: ' a ' });
    expect(request.mock.lastCall).toEqual([
      'staff',
      { query: { institutionId: 'i1', page: 1, limit: 20, q: undefined } },
    ]);
    await client.list({ institutionId: 'i1', page: 2, limit: 20, q: ' me ' });
    expect(request.mock.lastCall![1]).toEqual({
      query: { institutionId: 'i1', page: 2, limit: 20, q: 'me' },
    });
    await client.get('a/b');
    expect(data).toHaveBeenLastCalledWith('staff/a%2Fb');
    await client.deactivate('m1');
    expect(data).toHaveBeenLastCalledWith('staff/m1', { method: 'DELETE' });
    await client.block('m1', true);
    expect(data).toHaveBeenLastCalledWith('staff/m1/block', { method: 'POST' });
    await client.block('m1', false);
    expect(data).toHaveBeenLastCalledWith('staff/m1/unblock', { method: 'POST' });
    await client.setAadhaar('m1', null);
    expect(data).toHaveBeenLastCalledWith('staff/m1/identity', { method: 'PUT', body: { aadhaar: null } });
    data.mockResolvedValueOnce({ value: '234567890123' });
    await expect(client.revealAadhaar('m1', 'A good reason')).resolves.toBe('234567890123');
    expect(data).toHaveBeenLastCalledWith('staff/m1/identity/reveal', {
      method: 'POST',
      body: { field: 'aadhaar', reason: 'A good reason' },
    });
    await client.setPhoto('m1', null);
    expect(data).toHaveBeenLastCalledWith('staff/m1/photo', { method: 'PUT', body: { photoFileId: null } });
    await client.setSubjects('m1', ['su1']);
    expect(data).toHaveBeenLastCalledWith('staff/m1/subjects', {
      method: 'PUT',
      body: { subjectIds: ['su1'] },
    });
    await client.setInstitutions('m1', []);
    expect(data).toHaveBeenLastCalledWith('staff/m1/institutions', {
      method: 'PUT',
      body: { institutionIds: [] },
    });
    await client.documents('m1');
    expect(data).toHaveBeenLastCalledWith('staff/m1/documents');
    await client.attachDocument('m1', { title: 'Letter', fileId: 'f1' });
    expect(data).toHaveBeenLastCalledWith('staff/m1/documents', {
      method: 'POST',
      body: { title: 'Letter', fileId: 'f1' },
    });
    await client.removeDocument('doc/1');
    expect(data).toHaveBeenLastCalledWith('documents/doc%2F1', { method: 'DELETE' });
  });
});
