import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import { member } from '@/test/staff';
import { inEnglish, WordsProvider } from '@/words/words';
import { StaffAdminAccess } from './staff-admin-access';
import { useStaffMember } from './use-staff';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('./staff-api', async (original) => ({ ...(await original<object>()), staffApi: api }));

const institutions = vi.hoisted(() => ({
  list: vi.fn(),
  admins: vi.fn(),
  grantAdmin: vi.fn(),
  revokeAdmin: vi.fn(),
}));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

const SCHOOL = 'Sri Vidya High School';
const COLLEGE = 'Sri Vidya College';

/** A page of an Institution's Admins, by their staff records. */
const adminsPage = (staffMemberIds: string[], totalPages = 1) => ({
  items: staffMemberIds.map((staffMemberId) => ({ institutionId: 'i1', staffMemberId })),
  meta: { page: 1, limit: 100, totalItems: staffMemberIds.length, totalPages },
});

/** Which Institutions the server says they are an Admin of. */
let admin: string[] = [];

function Card({ id }: { id: string }) {
  const query = useStaffMember(id);
  return query.data ? <StaffAdminAccess member={query.data} /> : null;
}

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (id: string) => (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <Card key={id} id={id} />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
  const view = render(page('m1'));
  return {
    /** Another member's profile, over what was read for the first. */
    open: (id: string) => view.rerender(page(id)),
    // What a read settles to is told to the screen on the next tick.
    reread: () =>
      act(async () => {
        await queryClient.invalidateQueries();
        await new Promise((resolve) => setTimeout(resolve));
      }),
  };
}

const row = async (name: string) => within(await screen.findByRole('listitem', { name }));
const grant = inEnglish('staffAdminGrantAction');
const revoke = inEnglish('staffAdminRevokeAction');
const press = async (at: string, label: string) =>
  userEvent.click((await row(at)).getByRole('button', { name: label }));
const dialog = () => screen.getByRole('dialog');
const confirm = (label: string) => userEvent.click(within(dialog()).getByRole('button', { name: label }));
const said = (key: 'staffAdminGrantTitle' | 'staffAdminGranted', institution: string) =>
  inEnglish(key, { name: 'Meera Nair', institution });

beforeEach(() => {
  vi.resetAllMocks();
  admin = ['i2'];
  api.get.mockResolvedValue(member({ institutionIds: ['i2'] }));
  institutions.list.mockResolvedValue([
    { id: 'i1', name: SCHOOL },
    { id: 'i2', name: COLLEGE },
    { id: 'i3', name: 'Sri Vidya Primary School' },
  ]);
  institutions.admins.mockImplementation(async (id: string) =>
    adminsPage(admin.includes(id) ? ['m9', 'm1'] : ['m9']),
  );
  institutions.grantAdmin.mockImplementation(async (id: string) => void admin.push(id));
  institutions.revokeAdmin.mockImplementation(
    async (id: string) => void (admin = admin.filter((other) => other !== id)),
  );
});

describe('Admin access of a staff member', () => {
  it('lists the Institutions they are at, saying at which they are an Admin', async () => {
    show();

    const school = await row(SCHOOL);
    expect(school.getByText(inEnglish('staffAdminIsNot'))).toBeInTheDocument();
    expect(school.getByRole('button', { name: grant })).toHaveAccessibleDescription(SCHOOL);
    const college = await row(COLLEGE);
    expect(college.getByText(inEnglish('staffAdminIs'))).toBeInTheDocument();
    expect(college.getByRole('button', { name: revoke })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(institutions.admins).not.toHaveBeenCalledWith('i3', expect.anything());
  });

  it('reads the Admins page by page until they are found or there are no more', async () => {
    institutions.admins.mockImplementation(async (id: string, page: number) => {
      if (id === 'i1') return adminsPage(['m9'], 2);
      return adminsPage(page === 2 ? ['m1'] : ['m9'], 3);
    });
    show();

    expect((await row(COLLEGE)).getByText(inEnglish('staffAdminIs'))).toBeInTheDocument();
    expect((await row(SCHOOL)).getByText(inEnglish('staffAdminIsNot'))).toBeInTheDocument();
    expect(institutions.admins.mock.calls.filter(([id]) => id === 'i1')).toEqual([
      ['i1', 1],
      ['i1', 2],
    ]);
    expect(institutions.admins.mock.calls.filter(([id]) => id === 'i2')).toEqual([
      ['i2', 1],
      ['i2', 2],
    ]);
  });

  it('says when none of their Institutions is open', async () => {
    institutions.list.mockResolvedValue([{ id: 'i3', name: 'Sri Vidya Primary School' }]);
    show();

    expect(await screen.findByText(inEnglish('staffAdminEmpty'))).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(institutions.admins).not.toHaveBeenCalled();
  });

  it('makes them an Admin after asking', async () => {
    show();
    await press(SCHOOL, grant);

    expect(dialog()).toHaveAccessibleName(said('staffAdminGrantTitle', SCHOOL));
    expect(dialog()).toHaveAccessibleDescription(inEnglish('staffAdminGrantMessage'));
    expect(institutions.grantAdmin).not.toHaveBeenCalled();
    await confirm(grant);

    expect(await screen.findByText(said('staffAdminGranted', SCHOOL))).toBeInTheDocument();
    expect(institutions.grantAdmin).toHaveBeenCalledExactlyOnceWith('i1', 'm1');
    expect((await row(SCHOOL)).getByRole('button', { name: revoke })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('takes it away after asking', async () => {
    show();
    await press(COLLEGE, revoke);

    expect(dialog()).toHaveAccessibleName(
      inEnglish('staffAdminRevokeTitle', { name: 'Meera Nair', institution: COLLEGE }),
    );
    expect(dialog()).toHaveAccessibleDescription(inEnglish('staffAdminRevokeMessage'));
    // Enter must not take it away by accident.
    expect(within(dialog()).getByRole('button', { name: inEnglish('cancel') })).toHaveFocus();
    await confirm(revoke);

    expect(
      await screen.findByText(inEnglish('staffAdminRevoked', { name: 'Meera Nair', institution: COLLEGE })),
    ).toBeInTheDocument();
    expect(institutions.revokeAdmin).toHaveBeenCalledExactlyOnceWith('i2', 'm1');
    expect((await row(COLLEGE)).getByRole('button', { name: grant })).toBeInTheDocument();
  });

  it('sends nothing when the question is cancelled', async () => {
    show();
    await press(SCHOOL, grant);
    await confirm(inEnglish('cancel'));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    expect(institutions.grantAdmin).not.toHaveBeenCalled();
  });

  it('makes one change at a time', async () => {
    let answer = () => {};
    institutions.grantAdmin.mockReturnValue(new Promise<void>((resolve) => (answer = resolve)));
    show();
    await press(SCHOOL, grant);
    await confirm(grant);
    await confirm(grant);

    expect(within(dialog()).getByRole('button', { name: inEnglish('cancel') })).toBeDisabled();
    expect(within(dialog()).getByRole('button', { name: new RegExp(grant) })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    // The row's button and the question's both wait, and the other row asks nothing.
    const other = (await row(COLLEGE)).getByRole('button', { name: revoke, hidden: true });
    expect(other).toHaveAttribute('aria-disabled', 'true');
    const working = (await row(SCHOOL)).getByRole('button', { name: new RegExp(grant), hidden: true });
    expect(working).toHaveAttribute('aria-busy', 'true');
    admin.push('i1');
    await act(async () => answer());

    await screen.findByText(said('staffAdminGranted', SCHOOL));
    expect(institutions.grantAdmin).toHaveBeenCalledOnce();
    expect((await row(COLLEGE)).getByRole('button', { name: revoke })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it.each([
    ['ALREADY_ADMIN', 409, 'errorAdminAlready'],
    ['STAFF_BLOCKED', 422, 'webStaffBlocked'],
    ['STAFF_NOT_AT_INSTITUTION', 422, 'errorAdminNotAtInstitution'],
    ['INVALID_STATE', 409, 'errorAdminAccountState'],
    ['ACCOUNT_BLOCKED', 409, 'errorAccountBlocked'],
    ['ROLE_CONFLICT', 409, 'errorRoleConflict'],
    ['NOT_FOUND', 404, 'errorStaffNotFound'],
  ] as const)('says at the Institution why %s refused to make them one', async (code, status, word) => {
    institutions.grantAdmin.mockRejectedValue(refused(status, code));
    show();
    await press(SCHOOL, grant);
    await confirm(grant);

    expect(await (await row(SCHOOL)).findByText(inEnglish(word))).toBeInTheDocument();
    expect((await row(COLLEGE)).queryByText(inEnglish(word))).not.toBeInTheDocument();
    expect(screen.getAllByText(inEnglish(word))).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The next question starts afresh.
    await press(COLLEGE, revoke);
    expect(screen.queryByText(inEnglish(word))).not.toBeInTheDocument();
  });

  it('sends the same change again after it was refused', async () => {
    institutions.grantAdmin.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await press(SCHOOL, grant);
    await confirm(grant);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await press(SCHOOL, grant);
    await confirm(grant);

    expect(await screen.findByText(said('staffAdminGranted', SCHOOL))).toBeInTheDocument();
    expect(institutions.grantAdmin).toHaveBeenCalledTimes(2);
  });

  it('shows how things are when someone else took it away first', async () => {
    institutions.revokeAdmin.mockImplementation(async () => {
      admin = [];
      throw refused(404, 'NOT_FOUND');
    });
    show();
    await press(COLLEGE, revoke);
    await confirm(revoke);

    const college = await row(COLLEGE);
    expect(await college.findByText(inEnglish('errorAdminNotHeld'))).toBeInTheDocument();
    expect(college.getByRole('button', { name: grant })).toBeInTheDocument();
  });

  it('still says why when the refused Institution is no longer theirs', async () => {
    institutions.grantAdmin.mockImplementation(async () => {
      api.get.mockResolvedValue(member({ homeInstitutionId: 'i2', institutionIds: [] }));
      throw refused(422, 'STAFF_NOT_AT_INSTITUTION');
    });
    show();
    await press(SCHOOL, grant);
    await confirm(grant);

    const why = await screen.findByText(inEnglish('errorAdminNotAtInstitution'));
    expect(screen.queryByRole('listitem', { name: SCHOOL })).not.toBeInTheDocument();
    // The keyboard stays on the card, not dropped to the page with the button that went.
    await waitFor(() => expect(document.activeElement).toContainElement(why));
    expect(document.activeElement).not.toBe(document.body);
  });

  it('reads nothing of Admins until the Institutions are known', async () => {
    institutions.list.mockReturnValue(new Promise(() => {}));
    show();

    expect(await screen.findByRole('status', { name: inEnglish('loading') })).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    expect(screen.queryByRole('button', { name: inEnglish('retry') })).not.toBeInTheDocument();
    expect(institutions.admins).not.toHaveBeenCalled();
  });

  it('shows nothing read of one member on another’s profile', async () => {
    const { open } = show();
    await row(COLLEGE);
    api.get.mockResolvedValue(member({ id: 'm2', institutionIds: ['i2'] }));
    institutions.admins.mockReturnValue(new Promise(() => {}));

    open('m2');

    expect(await screen.findByRole('status', { name: inEnglish('loading') })).toBeInTheDocument();
    expect(screen.queryByText(inEnglish('staffAdminIs'))).not.toBeInTheDocument();
  });

  it('reads again when their other Institutions change', async () => {
    const { reread } = show();
    await row(COLLEGE);
    api.get.mockResolvedValue(member({ institutionIds: ['i2', 'i3'] }));
    admin = ['i2', 'i3'];

    await reread();

    expect((await row('Sri Vidya Primary School')).getByText(inEnglish('staffAdminIs'))).toBeInTheDocument();
  });

  it.each(['list', 'admins'] as const)(
    'offers to try again when the %s read fails, and shows nothing as known meanwhile',
    async (failing) => {
      institutions[failing].mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
      show();

      const retry = await screen.findByRole('button', { name: inEnglish('retry') });
      expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
      await userEvent.click(retry);

      expect((await row(COLLEGE)).getByText(inEnglish('staffAdminIs'))).toBeInTheDocument();
    },
  );

  it.each(['list', 'admins'] as const)(
    'keeps what was read, saying it may be out of date, when the %s read fails again',
    async (failing) => {
      const { reread } = show();
      await row(COLLEGE);
      institutions[failing].mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

      await reread();

      expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
      expect((await row(COLLEGE)).getByText(inEnglish('staffAdminIs'))).toBeInTheDocument();
    },
  );
});
