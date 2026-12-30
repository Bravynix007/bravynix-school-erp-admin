import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as ClientModule from '@/lib/api/client';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { createAchievementsApi } from '../achievements/achievements-api';
import type { Achievement, Stars } from '../achievements/types';
import type { StudentSummary } from '../students/types';
import { ClassroomScreen } from './classroom-screen';
import { ClassroomStudentScreen } from './classroom-student-screen';

const api = vi.hoisted(() => ({ list: vi.fn(), getInClassroom: vi.fn() }));
vi.mock('../students/students-api', async (original) => ({
  ...(await original<object>()),
  studentsApi: api,
}));

const stars = vi.hoisted(() => ({ list: vi.fn(), give: vi.fn(), remove: vi.fn() }));
vi.mock('../achievements/achievements-api', async (original) => ({
  ...(await original<object>()),
  achievementsApi: stars,
}));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));

const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));

const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

/** The links to private files, such as photos. */
const fileLink = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', async (original) => ({
  ...(await original<typeof ClientModule>()),
  api: { data: fileLink },
}));

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 4 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: {
      session: { activeContext: { roleCode: signedIn.roleCode, societyId: 's1' } },
      person: { id: 'me' },
    },
  }),
}));

const asha: StudentSummary = {
  id: 'st1',
  institutionId: 'i1',
  firstName: 'Asha',
  lastName: 'Rao',
  photoFileId: 'f1',
  placement: {
    academicYearId: 'y1',
    classId: 'c5',
    sectionId: 's5a',
    rollNumber: '12',
    startDate: '2026-06-01',
  },
};

/** STU-03 as a teacher reads it. */
const profile = {
  ...asha,
  gender: 2,
  dateOfBirth: '2015-04-09',
  bloodGroup: 'B+',
};

const page = (items: StudentSummary[], totalItems = items.length) => ({
  items,
  meta: { page: 1, limit: 20, totalItems, totalPages: Math.ceil(totalItems / 20) },
});

const star = (overrides: Partial<Achievement> = {}): Achievement => ({
  id: 'a1',
  tier: 2,
  description: 'Led the morning assembly',
  createdBy: { id: 'me' },
  // 1 December in the evening by UTC, already 2 December in India.
  createdAt: '2026-12-01T20:00:00.000Z',
  ...overrides,
});

const theirs = star({
  id: 'a2',
  tier: 3,
  description: 'Won the science quiz',
  createdBy: { id: 'someone' },
  createdAt: '2026-11-10T06:00:00.000Z',
});

const earned = (achievements: Achievement[] = [star(), theirs]): Stars => {
  const count = (tier: number) => achievements.filter((one) => one.tier === tier).length;
  return {
    stars: { total: achievements.length, silver: count(1), gold: count(2), platinum: count(3) },
    achievements,
  };
};

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

function show(
  screenOf: 'list' | 'one' = 'list',
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  /** Around the screen, where a test needs what the app has above it. */
  Around: (props: { children: ReactNode }) => ReactNode = ({ children }) => children,
) {
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Around>
        <WordsProvider>
          {screenOf === 'list' ? <ClassroomScreen /> : <ClassroomStudentScreen />}
        </WordsProvider>
      </Around>
    </QueryClientProvider>,
  );
  return {
    ...view,
    /** Everything shown is read again, as when the person comes back to the tab. */
    reread: () => act(() => queryClient.invalidateQueries()),
  };
}

const openProfile = (...rest: [QueryClient?, ((props: { children: ReactNode }) => ReactNode)?]) => {
  window.history.replaceState(null, '', '/school/my-students/view?id=st1');
  return show('one', ...rest);
};

const table = () => screen.findByRole('table', { name: 'My students' });
const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
const giveButton = () => screen.getByRole('button', { name: 'Give star' });
const why = () => screen.getByRole('textbox', { name: /^Why the student earned it/ });
const takeBack = () => screen.getByRole('button', { name: 'Take back: Led the morning assembly' });
const dialog = () => screen.getByRole('dialog', { name: 'Take back this star?' });
const confirm = () => within(dialog()).getByRole('button', { name: 'Take back' });

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/school/my-students');
  signedIn.roleCode = 4;
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 1 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
  ]);
  sections.list.mockImplementation(async (classId: string) => {
    // A class the teacher has no section of is refused to them.
    if (classId === 'c6') throw refused(403, 'NOT_ASSIGNED');
    return [{ id: 's5a', displayName: 'A' }];
  });
  fileLink.mockResolvedValue({ url: 'https://store.test/photo.jpg' });
  api.list.mockResolvedValue(page([asha]));
  api.getInClassroom.mockResolvedValue(profile);
  stars.list.mockResolvedValue(earned());
});

const announcements = vi.hoisted(() => ({ audiences: vi.fn(), send: vi.fn() }));
vi.mock('../announcements/announcements-api', () => ({ announcementsApi: announcements }));

describe('My students', () => {
  it('lists the students of the teacher’s sections with their place and roll number', async () => {
    show();
    await table();
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Class 5 · A'));
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('Asha Rao');
    expect(rows()[0]).toHaveTextContent('12');
    expect(screen.getByText('1 student')).toBeInTheDocument();
    expect(api.list).toHaveBeenLastCalledWith({
      institutionId: 'i1',
      page: 1,
      limit: 20,
      q: '',
      academicYearId: '',
      classId: '',
      sectionId: '',
    });
    // The refused class is not a failure, and there is nothing to filter or to add.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add student' })).not.toBeInTheDocument();
  });

  it('opens a student', async () => {
    show();
    await table();
    await userEvent.click(within(rows()[0]!).getByRole('button'));
    expect(router.push).toHaveBeenCalledWith('/school/my-students/view?id=st1');
  });

  it('says when no section has students', async () => {
    api.list.mockResolvedValue(page([]));
    show();
    expect(await screen.findByText('No students in your sections yet')).toBeInTheDocument();
  });

  it('searches by name or roll number, and says when nobody matches', async () => {
    api.list.mockImplementation(async (query: { q: string }) => page(query.q ? [] : [asha]));
    show();
    await table();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search name or roll' }), 'zz');
    expect(await screen.findByText('No students match "zz"')).toBeInTheDocument();
    expect(screen.getByText('Check the spelling, or search by roll number.')).toBeInTheDocument();
  });

  it('says why the classes could not be read, and reads them again', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    show();
    await table();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Class 5 · A'));
  });

  it('says so when the Institution is no longer theirs', async () => {
    api.list.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(
      await screen.findByText('This Institution could not be found. It may have been deactivated.'),
    ).toBeInTheDocument();
  });

  it('is for teachers alone', () => {
    signedIn.roleCode = 3;
    show();
    expect(screen.getByRole('heading', { name: "You don't have access to this." })).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
  });
});

describe('a student in my sections', () => {
  it('writes to them alone from their profile', async () => {
    announcements.send.mockResolvedValue({ id: 'an1', recipientCount: 1 });
    openProfile(undefined, ToastProvider);
    await userEvent.click(await screen.findByRole('button', { name: 'Notify Asha Rao' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Notify Asha Rao' }));
    await userEvent.type(dialog.getByRole('textbox', { name: /^Title/ }), 'Hello');
    await userEvent.type(dialog.getByRole('textbox', { name: /^Description/ }), 'Please call.');
    await userEvent.click(dialog.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sent to 1 person.')).toBeInTheDocument();
    expect(announcements.send).toHaveBeenCalledExactlyOnceWith(
      { audienceType: 5, targetStudentId: 'st1', title: 'Hello', body: 'Please call.' },
      expect.any(String),
    );
  });

  it('shows who they are and where they sit, and nothing of their family or admission', async () => {
    openProfile();
    expect(await screen.findByRole('heading', { level: 1, name: 'Asha Rao' })).toBeInTheDocument();
    expect(await screen.findByText('Class 5 · A · Roll 12')).toBeInTheDocument();
    for (const fact of ['Female', '09-04-2015', 'B+']) expect(screen.getByText(fact)).toBeInTheDocument();
    expect(screen.queryByText(/Admission/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Guardian/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit student' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Student photo')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My students' })).toHaveAttribute('href', '/school/my-students');
    expect(screen.getByRole('link', { name: 'Attendance' })).toHaveAttribute(
      'href',
      '/school/my-students/attendance?id=st1',
    );
    expect(screen.getByRole('link', { name: 'Exam results' })).toHaveAttribute(
      'href',
      '/school/my-students/results?id=st1',
    );
    expect(screen.getByRole('link', { name: 'Fees' })).toHaveAttribute(
      'href',
      '/school/my-students/fees?id=st1',
    );
    expect(api.getInClassroom).toHaveBeenCalledWith('st1');
  });

  it.each([
    [403, 'NOT_ASSIGNED', 'This student is not in one of your sections.'],
    [404, 'NOT_FOUND', 'This student could not be found.'],
  ])('says why %d %s shows nobody', async (status, code, copy) => {
    api.getInClassroom.mockRejectedValue(refused(status, code));
    openProfile();
    expect(await screen.findByText(copy)).toBeInTheDocument();
    expect(stars.list).not.toHaveBeenCalled();
  });

  it('takes down a student who is no longer theirs', async () => {
    const view = openProfile();
    await screen.findByRole('heading', { level: 1, name: 'Asha Rao' });
    api.getInClassroom.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    await view.reread();
    expect(await screen.findByText('This student is not in one of your sections.')).toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('keeps what was read when reading it again fails', async () => {
    const view = openProfile();
    await screen.findByRole('heading', { level: 1, name: 'Asha Rao' });
    api.getInClassroom.mockRejectedValue(refused(500, 'INTERNAL'));
    await view.reread();
    expect(await screen.findByText('Could not refresh. Showing what was loaded before.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Asha Rao' })).toBeInTheDocument();
  });

  it('is for teachers alone', () => {
    signedIn.roleCode = 2;
    openProfile();
    expect(screen.getByRole('heading', { name: "You don't have access to this." })).toBeInTheDocument();
    expect(api.getInClassroom).not.toHaveBeenCalled();
  });
});

describe('a student’s stars', () => {
  it('counts them by kind and lists them with the day in India', async () => {
    openProfile();
    expect(await screen.findByText('2 stars')).toBeInTheDocument();
    for (const count of ['Silver · 0', 'Gold · 1', 'Platinum · 1']) {
      expect(screen.getByText(count)).toBeInTheDocument();
    }
    expect(screen.getByText('Gold · 02-12-2026')).toBeInTheDocument();
    expect(screen.getByText('Platinum · 10-11-2026')).toBeInTheDocument();
    expect(screen.getByText('Won the science quiz')).toBeInTheDocument();
    expect(stars.list).toHaveBeenCalledWith('st1');
    // Reading the page moves the keyboard nowhere.
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(document.activeElement).toBe(document.body);
    // Another's star is not theirs to take back.
    expect(takeBack()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Won the science quiz/ })).not.toBeInTheDocument();
  });

  it('says when there are none, and counts a kind it does not know', async () => {
    stars.list.mockResolvedValue(earned([]));
    const view = openProfile();
    expect(await screen.findByText('No stars yet')).toBeInTheDocument();
    stars.list.mockResolvedValue(earned([star({ tier: 9 })]));
    await view.reread();
    expect(await screen.findByText('1 star')).toBeInTheDocument();
    // No name for it, so the day alone.
    expect(screen.getByText('02-12-2026')).toBeInTheDocument();
  });

  it('says why they could not be read, and reads them again', async () => {
    stars.list.mockRejectedValueOnce(refused(500, 'INTERNAL'));
    openProfile();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2 stars')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('gives a star of the kind chosen, once, and starts the form again', async () => {
    stars.give.mockResolvedValue(star({ id: 'a3' }));
    openProfile();
    await screen.findByText('2 stars');
    expect(screen.getByRole('radio', { name: 'Silver' })).toBeChecked();
    // Nothing is written: nothing is sent.
    await userEvent.click(giveButton());
    await userEvent.type(why(), '   ');
    await userEvent.click(giveButton());
    expect(stars.give).not.toHaveBeenCalled();

    stars.list.mockResolvedValue(earned([star({ id: 'a3', tier: 3, description: 'Kind' }), star(), theirs]));
    await userEvent.click(screen.getByRole('radio', { name: 'Platinum' }));
    await userEvent.type(why(), ' Helped a classmate ');
    await userEvent.dblClick(giveButton());
    expect(await screen.findByText('3 stars')).toBeInTheDocument();
    expect(stars.give).toHaveBeenCalledTimes(1);
    expect(stars.give).toHaveBeenCalledWith('st1', { tier: 3, description: 'Helped a classmate' });
    await waitFor(() => expect(why()).toHaveValue(''));
    // The keyboard stays where it was.
    expect(giveButton()).toHaveFocus();
    expect(giveButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it.each([
    [422, 'NO_CURRENT_PLACEMENT', 'The student is not in a class this year.'],
    [403, 'NOT_ASSIGNED', 'This student is not in one of your sections.'],
  ])('keeps what was written when %d %s refuses a star', async (status, code, copy) => {
    stars.give.mockRejectedValue(refused(status, code));
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.type(why(), 'Helped a classmate');
    await userEvent.click(giveButton());
    expect(await screen.findByText(copy)).toBeInTheDocument();
    expect(why()).toHaveValue('Helped a classmate');
    // The stars are read again, whatever was refused.
    await waitFor(() => expect(stars.list).toHaveBeenCalledTimes(2));
  });

  it('says what is wrong with the reason under it, until it is changed', async () => {
    stars.give.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'x', null, [
        { field: 'description', code: 'MAX_LENGTH', message: 'Too long.' },
      ]),
    );
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.type(why(), 'Helped');
    await userEvent.click(giveButton());
    await waitFor(() => expect(why()).toHaveAccessibleDescription('Too long.'));
    // Said under the field, and not again above the button.
    expect(screen.queryByText('VALIDATION_FAILED')).not.toBeInTheDocument();
    await userEvent.type(why(), '!');
    expect(why()).not.toHaveAccessibleDescription();
  });

  it('takes back a star after asking, and keeps the keyboard in the list', async () => {
    stars.remove.mockResolvedValue({ id: 'a1', status: 0 });
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.click(takeBack());
    expect(dialog()).toHaveTextContent("The star leaves the student's list and their count.");
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(stars.remove).not.toHaveBeenCalled();

    stars.list.mockResolvedValue(earned([theirs]));
    await userEvent.click(takeBack());
    await userEvent.click(confirm());
    expect(await screen.findByText('1 star')).toBeInTheDocument();
    expect(stars.remove).toHaveBeenCalledWith('a1');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it.each([
    [404, 'NOT_FOUND', 'The student or the star could not be found. The student may have been deactivated.'],
    [403, 'FORBIDDEN', "You don't have access to this."],
  ])('says why %d %s kept a star', async (status, code, copy) => {
    stars.remove.mockRejectedValue(refused(status, code));
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.click(takeBack());
    await userEvent.click(confirm());
    expect(await within(dialog()).findByText(copy)).toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    // The next question starts clean.
    await userEvent.click(takeBack());
    expect(within(dialog()).queryByText(copy)).not.toBeInTheDocument();
  });

  it('keeps the keyboard when the star refused is no longer listed', async () => {
    stars.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.click(takeBack());
    stars.list.mockResolvedValue(earned([theirs]));
    await userEvent.click(confirm());
    expect(await screen.findByText('1 star')).toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe('a student’s stars, while things change', () => {
  const pending = () => new Promise<never>(() => {});

  it('are not shown for the next student before theirs are read', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    window.history.replaceState(null, '', '/school/my-students/view?id=st1');
    const first = show('one', queryClient);
    await screen.findByText('2 stars');
    first.unmount();

    window.history.replaceState(null, '', '/school/my-students/view?id=st2');
    api.getInClassroom.mockReturnValue(pending());
    const waiting = show('one', queryClient);
    expect(screen.queryByRole('heading', { name: 'Asha Rao' })).not.toBeInTheDocument();
    waiting.unmount();

    // A third one, whose profile arrives: the read of the second is still on its way.
    window.history.replaceState(null, '', '/school/my-students/view?id=st3');
    api.getInClassroom.mockResolvedValue({ ...profile, id: 'st3', firstName: 'Ravi' });
    stars.list.mockReturnValue(pending());
    show('one', queryClient);
    await screen.findByRole('heading', { name: 'Ravi Rao' });
    expect(screen.queryByText('2 stars')).not.toBeInTheDocument();
  });

  it('stay, with a warning, when reading them again fails', async () => {
    window.history.replaceState(null, '', '/school/my-students/view?id=st1');
    const { reread } = show('one');
    await screen.findByText('2 stars');
    stars.list.mockRejectedValue(refused(500, 'INTERNAL'));

    await reread();

    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText('2 stars')).toBeInTheDocument();
  });

  it('say why the teacher may not read them', async () => {
    stars.list.mockRejectedValue(refused(403, 'NOT_ASSIGNED'));
    openProfile();

    expect(await screen.findByText('This student is not in one of your sections.')).toBeInTheDocument();
  });

  it('take a reason of up to 500 characters, locked while it is sent', async () => {
    stars.give.mockReturnValue(pending());
    openProfile();
    await screen.findByText('2 stars');
    expect(why()).toHaveAttribute('maxlength', '500');
    // Enter in a form, or a script, submits it whatever the button says.
    await userEvent.type(why(), '  ');
    fireEvent.submit(why().closest('form')!);

    await userEvent.type(why(), 'Helped');
    await userEvent.click(giveButton());

    // The blank one was not sent.
    await waitFor(() =>
      expect(stars.give).toHaveBeenCalledExactlyOnceWith('st1', { tier: 1, description: 'Helped' }),
    );
    expect(why()).toHaveAttribute('readonly');
  });

  it('show that one is being taken back', async () => {
    stars.remove.mockReturnValue(pending());
    openProfile();
    await screen.findByText('2 stars');
    await userEvent.click(takeBack());

    await userEvent.click(confirm());

    expect(within(dialog()).getByRole('button', { name: /Take back/ })).toHaveAttribute('aria-busy', 'true');
  });
});

describe('the stars API', () => {
  it('reads, gives and takes back', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const client = createAchievementsApi({ data } as unknown as ApiClient);
    await client.list('a/b');
    expect(data).toHaveBeenLastCalledWith('students/a%2Fb/achievements');
    await client.give('st1', { tier: 2, description: 'Helped' });
    expect(data).toHaveBeenLastCalledWith('students/st1/achievements', {
      method: 'POST',
      body: { tier: 2, description: 'Helped' },
    });
    await client.remove('a1');
    expect(data).toHaveBeenLastCalledWith('achievements/a1', { method: 'DELETE' });
  });
});
