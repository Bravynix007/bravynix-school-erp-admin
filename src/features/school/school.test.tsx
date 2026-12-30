import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAudience } from '@/features/auth/require-audience';
import { StartPage } from '@/features/auth/start-page';
import { ApiError } from '@/lib/api/api-error';
import type * as AuthApiModule from '@/lib/auth/auth-api';
import type { Me, RoleContext } from '@/lib/auth/auth-api';
import { destinationFor } from '@/lib/auth/me';
import { SessionProvider } from '@/lib/auth/session';
import { SESSION_CHANNEL } from '@/lib/auth/session-channel';
import { tokenStore } from '@/lib/auth/token-store';
import { noteSignIn, pickLanguage, readLanguage, setLanguage } from '@/words/language';
import { inEnglish, WordsProvider } from '@/words/words';
import { ChooseRole } from './choose-role';
import { ProfileScreen } from './profile-screen';
import { SchoolFrame } from './school-frame';
import { RequireSchoolUser } from './school-guard';
import { schoolNavigation } from './school-navigation';

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/school/profile/',
}));

const api = vi.hoisted(() => ({ refresh: vi.fn(), setSessionEndedHandler: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ api }));

const authApi = vi.hoisted(() => ({
  me: vi.fn(),
  switchRole: vi.fn(),
  changeLanguage: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@/lib/auth/auth-api', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthApiModule>()),
  authApi,
}));

vi.mock('./notifications/notifications-api', () => ({
  notificationsApi: { unreadCount: () => Promise.resolve(2) },
}));

const admin: RoleContext = {
  roleCode: 3,
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  isBlocked: false,
};
const teacher: RoleContext = { ...admin, roleCode: 4 };
const parent: RoleContext = { roleCode: 5, societyId: null, societyName: null, isBlocked: false };

/** A part of a page that stays open over a role change, showing what the server answered it with. */
function Reader() {
  const read = useQuery({
    queryKey: ['reader'],
    queryFn: async () => `read as ${tokenStore.get() ?? 'first'}`,
  });
  return <p>{read.data ?? 'reading'}</p>;
}

/** An answer of ME-01 that arrives when the test says, and what it then changes is on the screen. */
function lateAnswer() {
  let resolve: (who: Me) => void = () => {};
  const answer = new Promise<Me>((done) => {
    resolve = done;
  });
  const arrive = (who: Me) =>
    act(async () => {
      resolve(who);
      await new Promise((done) => setTimeout(done, 50));
    });
  return { answer, arrive };
}

function me(overrides: Partial<Me> & { language?: string } = {}): Me {
  const { language = 'en', ...rest } = overrides;
  return {
    userType: 3,
    session: { activeContext: admin },
    person: {
      id: 'p1',
      email: 'priya@school.test',
      firstName: 'Priya',
      lastName: 'Sharma',
      preferredLanguage: language,
    },
    contexts: [admin, teacher],
    ...rest,
  };
}

const superAdmin = () => me({ userType: 1, session: { activeContext: { ...parent, roleCode: 1 } } });
const noRoleYet = (contexts: RoleContext[]) =>
  me({ userType: null, session: { activeContext: null }, contexts });

function renderSignedIn(children: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <WordsProvider>{children}</WordsProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

const frame = () =>
  renderSignedIn(
    <RequireSchoolUser withRole>
      {(who) => (
        <SchoolFrame me={who}>
          <ProfileScreen me={who} />
        </SchoolFrame>
      )}
    </RequireSchoolUser>,
  );

const chooser = () =>
  renderSignedIn(<RequireSchoolUser withRole={false}>{(who) => <ChooseRole me={who} />}</RequireSchoolUser>);

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  tokenStore.clear();
  act(() => setLanguage('en'));
  api.refresh.mockResolvedValue({ ok: true });
});

const HINDI_EXPIRED = 'आपका सेशन खत्म हो गया। फिर से साइन इन करें।';

describe('where each person starts', () => {
  it.each([
    ['a Super Admin', superAdmin(), '/dashboard'],
    ['a school user with a role in use', me(), '/school/home'],
    ['a school user who has not chosen a role', noRoleYet([admin, teacher]), '/school/choose-role'],
  ])('%s', (_, who, address) => {
    expect(destinationFor(who)).toBe(address);
  });
});

describe('pages for one kind of person', () => {
  it.each([
    ['a Super Admin away from a school page', superAdmin(), '/dashboard'],
    ['a school user without a role to choose one first', noRoleYet([admin, teacher]), '/school/choose-role'],
  ])('sends %s, without drawing the page', async (_, who, address) => {
    authApi.me.mockResolvedValue(who);
    frame();
    await waitFor(() => expect(replace).toHaveBeenCalledWith(address));
    expect(screen.queryByRole('heading', { name: 'Profile' })).not.toBeInTheDocument();
  });

  it('sends a school user away from a console page', async () => {
    authApi.me.mockResolvedValue(me());
    renderSignedIn(
      <RequireAudience allows={(who) => who.userType === 1}>{() => <p>Societies</p>}</RequireAudience>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/school/home'));
    expect(screen.queryByText('Societies')).not.toBeInTheDocument();
  });

  it('sends a person with no session to sign in', async () => {
    api.refresh.mockResolvedValue({
      ok: false,
      error: new ApiError(401, 'REFRESH_TOKEN_INVALID', 'x', null),
    });
    frame();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(authApi.me).not.toHaveBeenCalled();
  });

  it('offers to try again when who is signed in cannot be read', async () => {
    authApi.me
      .mockRejectedValueOnce(ApiError.network(new TypeError('Failed to fetch')))
      .mockResolvedValue(me());
    frame();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });
});

describe('the school frame and Profile', () => {
  it.each([
    ['an Owner', 2, true],
    ['an Institution Admin', 3, true],
    ['a teacher', 4, true],
    ['a parent', 5, false],
  ])('lists the daily work for %s: %s', (_who, roleCode, listed) => {
    // A week of one's own is a teacher's.
    expect(
      schoolNavigation(inEnglish, roleCode).some((group) =>
        group.items.some((page) => page.href === '/school/timetable'),
      ),
    ).toBe(roleCode === 4);
    const pages = schoolNavigation(inEnglish, roleCode).flatMap((group) => group.items);
    // So are the papers one marks and watches over.
    expect(pages.some((page) => page.href === '/school/exam-schedule')).toBe(roleCode === 4);
    // Notes and checklists are the person's own, in every role.
    for (const href of ['/school/notes', '/school/checklists']) {
      expect(pages.some((page) => page.href === href)).toBe(true);
    }
    for (const href of ['/school/attendance', '/school/diary']) {
      expect(pages.some((page) => page.href === href)).toBe(listed);
    }
  });

  const withRecord: RoleContext = { ...teacher, staffMemberId: 'm1' };

  it.each([
    [withRecord, true],
    [teacher, false],
    [{ ...admin, staffMemberId: 'm1' }, false],
  ])('leads from the profile to a teacher’s own record: %o, %s', async (activeContext, offered) => {
    authApi.me.mockResolvedValue(me({ session: { activeContext }, contexts: [activeContext] }));
    frame();
    await screen.findByRole('heading', { name: 'Profile' });
    const link = screen.queryByRole('link', { name: 'My details' });
    if (offered) expect(link).toHaveAttribute('href', '/school/my-details');
    else expect(link).not.toBeInTheDocument();
  });

  it('names the Society, the person, the role in use and what they can reach', async () => {
    authApi.me.mockResolvedValue(me());
    frame();
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    const header = within(screen.getByRole('banner'));
    expect(header.getByText('Sri Vidya Educational Society')).toBeInTheDocument();
    expect(header.getByText('Priya Sharma')).toBeInTheDocument();
    expect(header.getByRole('button', { name: 'Institution Admin, Switch role' })).toBeInTheDocument();
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Home',
      'Attendance',
      'Diary',
      'Events',
      'Marks to verify',
      'My Notes',
      'My Checklists',
      'Notifications',
      'Profile',
      'Institutions',
      'Academic years',
      'Period timings',
      'Subjects',
      'Grade bands',
      'Manage Fees',
      'Fee receipt',
      'Exams',
      'Classes',
      'Teachers / Staff',
      'Students',
    ]);
    expect(await header.findByRole('link', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('priya@school.test')).toBeInTheDocument();
  });

  it('offers no switch to a person with one role, and calls them by email while they have no name', async () => {
    authApi.me.mockResolvedValue({
      ...me({ contexts: [admin] }),
      person: { email: 'new@school.test', firstName: null, lastName: null, preferredLanguage: 'en' },
    });
    frame();
    await screen.findByRole('heading', { name: 'Profile' });
    expect(screen.queryByRole('button', { name: /Switch role/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('new@school.test')).toBeInTheDocument();
  });

  it('opens the navigation from the menu button on a narrow screen', async () => {
    authApi.me.mockResolvedValue(me());
    frame();
    await userEvent.click(await screen.findByRole('button', { name: 'Menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Main' });
    expect(within(drawer).getByRole('link', { name: 'Profile' })).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('dialog', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('switches role, keeping nothing of the last one, and goes to that role’s home', async () => {
    authApi.me.mockResolvedValue(me());
    authApi.switchRole.mockResolvedValue({ accessToken: 'as-teacher', userType: 4, activeContext: teacher });
    frame();
    await userEvent.click(await screen.findByRole('button', { name: 'Institution Admin, Switch role' }));
    const dialog = screen.getByRole('dialog', { name: 'Switch role' });
    expect(within(dialog).getByRole('button', { name: /Institution Admin/ })).toHaveAttribute(
      'aria-current',
      'true',
    );

    await userEvent.click(within(dialog).getByRole('button', { name: /Teacher \/ Staff/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/school/home'));
    expect(authApi.switchRole).toHaveBeenCalledWith(teacher);
    expect(tokenStore.get()).toBe('as-teacher');
    expect(await screen.findByRole('button', { name: 'Teacher / Staff, Switch role' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('saves a chosen language to the account before showing it', async () => {
    authApi.me.mockResolvedValue(me());
    authApi.changeLanguage.mockResolvedValue(me({ language: 'hi' }));
    frame();
    await userEvent.selectOptions((await screen.findAllByRole('combobox', { name: 'Language' }))[0]!, 'hi');
    expect(authApi.changeLanguage).toHaveBeenCalledWith('hi');
    expect(await screen.findByRole('heading', { name: 'प्रोफ़ाइल' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi');
  });

  it('keeps the language and says why when it cannot be saved', async () => {
    authApi.me.mockResolvedValue(me());
    authApi.changeLanguage.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    frame();
    await userEvent.selectOptions((await screen.findAllByRole('combobox', { name: 'Language' }))[0]!, 'kn');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Can't reach the server/);
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });

  it("follows the account's language", async () => {
    authApi.me.mockResolvedValue(me({ language: 'kn' }));
    frame();
    expect(await screen.findByRole('heading', { name: 'ಪ್ರೊಫೈಲ್' })).toBeInTheDocument();
    expect(authApi.changeLanguage).not.toHaveBeenCalled();
  });

  it('gives the account the language picked on the sign-in page', async () => {
    act(() => pickLanguage('te'));
    noteSignIn();
    authApi.me.mockResolvedValue(me());
    authApi.changeLanguage.mockResolvedValue(me({ language: 'te' }));
    frame();
    await waitFor(() => expect(authApi.changeLanguage).toHaveBeenCalledWith('te'));
    expect(authApi.changeLanguage).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('heading', { name: 'ప్రొఫైల్' })).toBeInTheDocument();
  });

  /** This tab, open on the sign-in page while another one signs a person in. */
  async function signedInElsewhere() {
    const tab = renderSignedIn(null);
    await waitFor(() => expect(api.refresh).toHaveBeenCalledTimes(1));
    const other = new BroadcastChannel(SESSION_CHANNEL);
    other.postMessage({ type: 'signed-in' });
    // Heard: this tab asks whose session it is now.
    await waitFor(() => expect(api.refresh).toHaveBeenCalledTimes(2));
    other.close();
    tab.unmount();
  }

  /** The English teacher's school page: their language stays, on the account and on the screen. */
  async function staysEnglish() {
    authApi.me.mockResolvedValue(me());
    frame();
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(authApi.changeLanguage).not.toHaveBeenCalled();
  }

  it('does not give the next person the language picked before someone signed in elsewhere', async () => {
    act(() => pickLanguage('kn'));
    await signedInElsewhere();
    // The person at this tab now picks nothing.
    noteSignIn();
    await staysEnglish();
  });

  it('does not give a person who signs in elsewhere what was noted for an earlier sign-in here', async () => {
    // A Super Admin's: no school page ever took it.
    act(() => pickLanguage('kn'));
    noteSignIn();
    await signedInElsewhere();
    await staysEnglish();
  });

  it('does not take a pick that another tab has since changed on screen', async () => {
    act(() => pickLanguage('kn'));
    act(() => setLanguage('hi'));
    noteSignIn();
    await staysEnglish();
  });
});

describe('choosing a role', () => {
  it('lists each role with its Society, and goes home as the one picked', async () => {
    authApi.me.mockResolvedValue(noRoleYet([admin, parent]));
    authApi.switchRole.mockResolvedValue({ accessToken: 'as-parent', userType: 5, activeContext: parent });
    chooser();
    expect(await screen.findByRole('heading', { name: 'Choose a role' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Institution Admin\s*Sri Vidya Educational Society/ }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Parent \/ Student/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/school/home'));
    expect(authApi.switchRole).toHaveBeenCalledWith(parent);
  });

  it.each([
    ['CONTEXT_NOT_AVAILABLE', {}, 'You no longer have that role. Choose another one or sign in again.'],
    ['ACCESS_BLOCKED', {}, 'Access is blocked for that role. Choose another one or contact your Society.'],
    [
      'SECTION_BLOCKED',
      { section: 'owners' },
      'Access to your Society is blocked. Contact BravyNix support.',
    ],
    ['SECTION_BLOCKED', { section: 'staff' }, 'Access is blocked for your group. Contact your Society.'],
  ])('says why %s %o refused it', async (code, details, copy) => {
    authApi.me.mockResolvedValue(noRoleYet([{ ...admin, isBlocked: true }, teacher]));
    authApi.switchRole.mockRejectedValue(new ApiError(403, code, 'x', null, [], details));
    chooser();
    const blocked = await screen.findByRole('button', { name: /Institution Admin/ });
    expect(blocked).toHaveTextContent('Blocked');
    await userEvent.click(blocked);
    expect(await screen.findByRole('alert')).toHaveTextContent(copy);
    expect(replace).not.toHaveBeenCalled();
  });

  it('says so when the account has no role, and offers to log out', async () => {
    authApi.me.mockResolvedValue(noRoleYet([]));
    authApi.logout.mockResolvedValue(null);
    chooser();
    expect(await screen.findByRole('heading', { name: 'No role available' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });

  it('says why a school session ended in the words the app uses', async () => {
    authApi.me.mockResolvedValue(me());
    let end: (error: ApiError) => void = () => {};
    api.setSessionEndedHandler.mockImplementation((handler) => {
      end = handler ?? end;
    });
    frame();
    await screen.findByRole('heading', { name: 'Profile' });
    act(() => end(new ApiError(401, 'SESSION_ENDED', 'x', null, [], { reason: 'admin_revoked' })));
    expect(
      screen.getByText('Your Institution Admin access was removed. Sign in again to use your other roles.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('priya@school.test')).not.toBeInTheDocument();
  });
});

describe('when something goes wrong', () => {
  const switchToTeacher = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Institution Admin, Switch role' }));
    const dialog = screen.getByRole('dialog', { name: 'Switch role' });
    await userEvent.click(within(dialog).getByRole('button', { name: /Teacher \/ Staff/ }));
  };

  it('tells an open page of a role change, so that it reads as the new role', async () => {
    authApi.me.mockResolvedValue(me());
    authApi.switchRole.mockResolvedValue({ accessToken: 'as-teacher', userType: 4, activeContext: teacher });
    // One element for every render, so only its own query can draw it again.
    const reader = <Reader />;
    renderSignedIn(
      <RequireSchoolUser withRole>{(who) => <SchoolFrame me={who}>{reader}</SchoolFrame>}</RequireSchoolUser>,
    );
    expect(await screen.findByText('read as first')).toBeInTheDocument();
    await switchToTeacher();
    expect(await screen.findByText('read as as-teacher')).toBeInTheDocument();
  });

  it('reads who is signed in again when the answer to a role change is lost', async () => {
    authApi.me.mockResolvedValueOnce(me());
    authApi.me.mockResolvedValue(me({ userType: 4, session: { activeContext: teacher } }));
    authApi.switchRole.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    const other = new BroadcastChannel(SESSION_CHANNEL);
    const heard = vi.fn();
    other.onmessage = (event) => heard(event.data);
    frame();
    await switchToTeacher();
    expect(await screen.findByRole('button', { name: 'Teacher / Staff, Switch role' })).toBeInTheDocument();
    await waitFor(() => expect(heard).toHaveBeenCalledWith({ type: 'read-again' }));
    other.close();
  });

  it('leaves the other tab on its page when a role change fails', async () => {
    authApi.me.mockResolvedValueOnce(me()).mockResolvedValueOnce(me());
    authApi.me.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    authApi.switchRole.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    const otherTab = renderSignedIn(<RequireSchoolUser withRole>{() => <Reader />}</RequireSchoolUser>);
    expect(await within(otherTab.container).findByText('read as first')).toBeInTheDocument();
    frame();

    await switchToTeacher();
    // Both tabs have asked again who is signed in, and neither got an answer.
    await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(4));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(within(otherTab.container).getByText('read as first')).toBeInTheDocument();
    expect(within(otherTab.container).queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  it('keeps a saved language when another tab is answered late, from before the save', async () => {
    const fromBeforeTheSave = lateAnswer();
    authApi.me.mockReturnValueOnce(fromBeforeTheSave.answer).mockResolvedValueOnce(me());
    authApi.me.mockResolvedValue(me({ language: 'te' }));
    authApi.changeLanguage.mockResolvedValue(me({ language: 'te' }));
    const otherTab = within(frame().container);
    await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(1));

    act(() => pickLanguage('te'));
    noteSignIn();
    frame();
    // The other tab hears of the save and asks again.
    await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(3));
    await fromBeforeTheSave.arrive(me());

    expect(await otherTab.findByRole('heading', { name: 'ప్రొఫైల్' })).toBeInTheDocument();
    expect(readLanguage()).toBe('te');
  });

  it('keeps a saved language when a read begun before the save is answered after it', async () => {
    const fromBeforeTheSave = lateAnswer();
    authApi.me.mockResolvedValueOnce(me()).mockReturnValueOnce(fromBeforeTheSave.answer);
    authApi.changeLanguage.mockResolvedValue(me({ language: 'hi' }));
    frame();
    const select = (await screen.findAllByRole('combobox', { name: 'Language' }))[0]!;
    const other = new BroadcastChannel(SESSION_CHANNEL);
    other.postMessage({ type: 'read-again' });
    await waitFor(() => expect(authApi.me).toHaveBeenCalledTimes(2));

    await userEvent.selectOptions(select, 'hi');
    expect(await screen.findByRole('heading', { name: 'प्रोफ़ाइल' })).toBeInTheDocument();
    await fromBeforeTheSave.arrive(me());

    expect(screen.getByRole('heading', { name: 'प्रोफ़ाइल' })).toBeInTheDocument();
    expect(readLanguage()).toBe('hi');
    other.close();
  });

  it('offers to try again when who is signed in cannot be read', async () => {
    authApi.me.mockRejectedValueOnce(ApiError.network(new TypeError('Failed to fetch')));
    authApi.me.mockResolvedValue(me());
    frame();
    await userEvent.click(await screen.findByRole('button', { name: /Try again/ }));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });

  it('stays signed in and says so when signing out fails', async () => {
    authApi.me.mockResolvedValue(me());
    authApi.logout.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    frame();
    const header = within(await screen.findByRole('banner'));
    await userEvent.click(header.getByRole('button', { name: 'Log out' }));
    expect(await header.findByRole('alert')).toHaveTextContent(/Can't reach the server/);
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
  });

  it('gives the reason a session ended on the start page in the language of the page', async () => {
    act(() => setLanguage('hi'));
    authApi.me.mockReturnValue(new Promise(() => {}));
    renderSignedIn(<StartPage />);
    await waitFor(() => expect(document.documentElement.lang).toBe('hi'));
    const [ended] = api.setSessionEndedHandler.mock.lastCall as [(error: ApiError) => void];
    act(() => ended(new ApiError(401, 'TOKEN_EXPIRED', 'Expired', 'r1')));
    expect(await screen.findByText(HINDI_EXPIRED)).toBeInTheDocument();
  });
});
