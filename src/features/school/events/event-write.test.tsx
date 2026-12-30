import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import type * as DateModule from '@/lib/format/date';
import { addDays, formatSchoolDate, todayIst } from '@/lib/format/date';
import { inEnglish, WordsProvider } from '@/words/words';
import { STUDENT_KEY } from '../attendance/use-attendance';
import { EventAddScreen } from './event-add-screen';
import { EventEditScreen } from './event-edit-screen';
import { EventScreen } from './event-screen';
import type * as ApiModule from './events-api';
import { createEventsApi } from './events-api';
import { EventsScreen } from './events-screen';
import type { EventFields, SchoolEvent } from './types';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  move: vi.fn(),
}));
vi.mock('./events-api', async (original) => ({
  ...(await original<typeof ApiModule>()),
  eventsApi: api,
}));
const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));
const allClasses = vi.hoisted(() => vi.fn());
vi.mock('../classes/class-choices', () => ({ allClassChoices: allClasses, classChoices: vi.fn() }));
const uploadPhoto = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-picture', () => ({ uploadPhoto }));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// One day for the whole file: else a run that crosses midnight in India draws another day than the one expected.
vi.mock('@/lib/format/date', async (original) => {
  const dates = await original<typeof DateModule>();
  const day = dates.todayIst();
  return { ...dates, todayIst: (now?: Date) => (now ? dates.todayIst(now) : day) };
});

/** 2 an Owner, 3 an Institution Admin, 4 a Teacher. */
const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({
    data: { session: { activeContext: { ...signedIn, societyId: 's1' } }, person: { id: 'me' } },
  }),
}));

const today = todayIst();
const SCHOOL = { id: 'i1', name: 'Sri Vidya High School' };
const COLLEGE = { id: 'i2', name: 'Sri Vidya PU College' };
const category = { id: 'cat', name: 'Primary', code: 'P' };
const CLASSES = [
  { id: 'pc1', name: 'Class 1', category },
  { id: 'pc2', name: 'Class 2', category },
];

const event = (overrides: Partial<SchoolEvent> = {}): SchoolEvent => ({
  id: 'ev1',
  title: 'Annual Day',
  description: null,
  venue: 'Main ground',
  startDate: today,
  endDate: today,
  durationLabel: 'Evening programme',
  audience: 1,
  scope: 2,
  presetImageCode: null,
  image: null,
  isHoliday: false,
  holidayType: null,
  holidayForStudents: false,
  holidayForStaff: false,
  holidayPredefinedClassIds: [],
  institutionId: 'i1',
  canEdit: true,
  version: 3,
  ...overrides,
});

type FieldErrors = ApiError['fieldErrors'];
const refused = (status: number, code: string, errors: FieldErrors = []) =>
  new ApiError(status, code, 'refused', 'req-1', errors);
const fieldRefused = (field: string, code: string, message = 'refused') =>
  refused(400, 'VALIDATION_FAILED', [{ field, code, message }]);

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/school/events/add');
  signedIn.roleCode = 3;
  URL.createObjectURL = vi.fn(() => 'blob:chosen');
  URL.revokeObjectURL = vi.fn();
  institutions.list.mockResolvedValue([SCHOOL]);
  allClasses.mockResolvedValue(CLASSES);
  api.list.mockResolvedValue([]);
  api.get.mockResolvedValue(event());
  api.create.mockImplementation(async (body: EventFields) => event({ startDate: body.startDate }));
  api.update.mockResolvedValue(event({ version: 4 }));
  api.remove.mockResolvedValue({ id: 'ev1', status: 0 });
  api.move.mockResolvedValue(event({ version: 4 }));
  uploadPhoto.mockResolvedValue('file-1');
});

const newClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });

function show(Screen: () => React.ReactNode, client = newClient()) {
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <Screen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

const open = (path: string, Screen: () => React.ReactNode) => {
  window.history.replaceState(null, '', path);
  return show(Screen);
};
const openAdd = async () => {
  open('/school/events/add?month=2027-01&show=holidays', EventAddScreen);
  await screen.findByRole('button', { name: inEnglish('formSave') });
};
const openEdit = async (overrides: Partial<SchoolEvent> = {}) => {
  api.get.mockResolvedValue(event(overrides));
  const client = open('/school/events/edit?id=ev1', EventEditScreen);
  await screen.findByRole('button', { name: inEnglish('formSave') });
  return client;
};
const openDetail = async (overrides: Partial<SchoolEvent> = {}) => {
  api.get.mockResolvedValue(event(overrides));
  const client = open('/school/events/view?id=ev1', EventScreen);
  await screen.findByRole('heading', { level: 1, name: 'Annual Day' });
  return client;
};

/** What else a change to an event shows in, as if it had been read before. */
const ELSEWHERE = [
  ['school', 'events', 'month', '2027-01', false],
  ['school', 'home', 'i1'],
  [...STUDENT_KEY, 'st1'],
];
const seedElsewhere = (client: QueryClient) => ELSEWHERE.forEach((key) => client.setQueryData(key, []));
const readAgain = (client: QueryClient) => ELSEWHERE.map((key) => client.getQueryState(key)?.isInvalidated);

type Word = Parameters<typeof inEnglish>[0];
const field = (name: Word) => screen.getByLabelText<HTMLInputElement>(new RegExp(`^${inEnglish(name)}`));
const noField = (name: Word) => screen.queryByLabelText(new RegExp(`^${inEnglish(name)}`));
const button = (name: Word) => screen.getByRole('button', { name: inEnglish(name) });
const noButton = (name: Word) => screen.queryByRole('button', { name: inEnglish(name) });
const save = () => userEvent.click(button('formSave'));
const tick = (name: Word | { label: string }) =>
  userEvent.click(
    screen.getByRole('checkbox', { name: typeof name === 'string' ? inEnglish(name) : name.label }),
  );
const choose = (name: Word, value: string) => userEvent.selectOptions(field(name), value);
// "Picture" begins the name of the file control as well.
const preset = () => screen.getByRole('combobox', { name: inEnglish('eventFieldPicture') });
const choosePreset = (code: string) => userEvent.selectOptions(preset(), code);
const day = (name: Word, value: string) => fireEvent.change(field(name), { target: { value } });
const picture = new File(['x'], 'day.png', { type: 'image/png' });
const sendPicture = () =>
  userEvent.upload(
    screen.getByLabelText(inEnglish('eventPictureLabel'), {
      selector: 'input',
    }),
    picture,
  );
const sentPicture = () => screen.queryByRole('img', { name: inEnglish('eventPictureLabel') });
const fill = async () => {
  await userEvent.type(field('eventFieldTitle'), '  Sports Day  ');
  await userEvent.type(field('eventFieldDuration'), 'Full day');
};
const created = () => api.create.mock.calls[0]![0] as Record<string, unknown>;

describe('who adds an event', () => {
  it.each([2, 3])('offers role %i the way to it, which remembers the month and filter', async (roleCode) => {
    signedIn.roleCode = roleCode;
    open('/school/events?month=2027-01', EventsScreen);

    const link = screen.getByRole('link', { name: inEnglish('eventAdd') });
    expect(link).toHaveAttribute('href', '/school/events/add?month=2027-01');
    await userEvent.click(screen.getByRole('tab', { name: inEnglish('eventsFilterHolidays') }));
    expect(link).toHaveAttribute('href', '/school/events/add?month=2027-01&show=holidays');
  });

  it('offers a teacher none, and turns them away from the form', () => {
    signedIn.roleCode = 4;
    open('/school/events', EventsScreen);
    expect(screen.queryByRole('link', { name: inEnglish('eventAdd') })).not.toBeInTheDocument();
  });

  it.each([EventAddScreen, EventEditScreen])('keeps the form from a teacher', (Screen) => {
    signedIn.roleCode = 4;
    open('/school/events/edit?id=ev1', Screen);
    expect(screen.getByText(inEnglish('errorForbidden'))).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
    expect(institutions.list).not.toHaveBeenCalled();
  });
});

describe('adding an event', () => {
  it('sends what was typed for the only Institution, and lands on its month', async () => {
    await openAdd();
    expect(field('eventFieldStart')).toHaveValue(today);
    expect(field('eventFieldEnd')).toHaveValue(today);
    // An Admin's event is for an Institution; there is one to choose, and it is chosen.
    expect(noField('eventScope')).not.toBeInTheDocument();
    expect(field('eventFieldInstitution')).toHaveValue('i1');
    expect(screen.getByRole('link', { name: inEnglish('cancel') })).toHaveAttribute(
      'href',
      '/school/events?month=2027-01&show=holidays',
    );

    await fill();
    await choose('eventAudience', '3');
    await userEvent.type(field('eventFieldDescription'), '   ');
    await save();

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(`/school/events?month=${today.slice(0, 7)}`),
    );
    expect(api.create).toHaveBeenCalledOnce();
    expect(created()).toEqual({
      title: 'Sports Day',
      startDate: today,
      endDate: today,
      durationLabel: 'Full day',
      description: null,
      venue: null,
      audience: 3,
      presetImageCode: null,
      imageFileId: null,
      isHoliday: false,
      holidayType: null,
      holidayForStudents: false,
      holidayForStaff: false,
      holidayPredefinedClassIds: [],
      scope: 2,
      institutionId: 'i1',
    });
    expect(await screen.findByText(inEnglish('eventSaved'))).toBeInTheDocument();
  });

  it('asks for what is missing before anything is sent', async () => {
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openAdd();
    day('eventFieldStart', '');
    await save();

    expect(field('eventFieldTitle')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(field('eventFieldTitle')).toHaveFocus();
    expect(field('eventFieldDuration')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(field('eventFieldStart')).toHaveAccessibleDescription(inEnglish('chooseDate'));
    expect(field('eventFieldInstitution')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(api.create).not.toHaveBeenCalled();

    await userEvent.type(field('eventFieldTitle'), 'A');
    expect(field('eventFieldTitle')).not.toHaveAttribute('aria-invalid');
  });

  it('lets an Owner add one for the whole Society, which names no Institution', async () => {
    signedIn.roleCode = 2;
    await openAdd();
    expect(field('eventScope')).toHaveValue('1');
    expect(noField('eventFieldInstitution')).not.toBeInTheDocument();

    await fill();
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created().scope).toBe(1);
    expect(created()).not.toHaveProperty('institutionId');
  });

  it('says there is nowhere to add one without an Institution', async () => {
    institutions.list.mockResolvedValue([]);
    open('/school/events/add', EventAddScreen);
    expect(await screen.findByText(inEnglish('errorEventNoInstitutions'))).toBeInTheDocument();
    expect(noButton('formSave')).not.toBeInTheDocument();
  });

  it('offers to read the classes again when they could not be read', async () => {
    allClasses.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open('/school/events/add', EventAddScreen);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('button', { name: inEnglish('formSave') })).toBeInTheDocument();
    // Try again went with the failure; the keyboard did not go to the top of the page.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it.each([
    ['/school/events/add', EventAddScreen],
    // A holiday for students of an event of the whole Society waits for both.
    ['/school/events/edit?id=ev1', EventEditScreen],
  ])('reads both lists again at one press when neither could be read on %s', async (path, Screen) => {
    api.get.mockResolvedValue(event({ scope: 1, institutionId: null }));
    institutions.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    allClasses.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    signedIn.roleCode = 2;
    open(path, Screen);

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await screen.findByRole('button', { name: inEnglish('formSave') })).toBeInTheDocument();
    expect(institutions.list).toHaveBeenCalledTimes(2);
    expect(allClasses).toHaveBeenCalledTimes(2);
  });

  /** A holiday for Class 1 alone, which is taken away as it is saved. */
  const refusedForClassOne = async (left = CLASSES.slice(1)) => {
    api.create.mockRejectedValueOnce(
      refused(422, 'REFERENCE_INACTIVE', [
        { field: 'holidayPredefinedClassIds[0]', code: 'REFERENCE_INACTIVE', message: 'inactive' },
      ]),
    );
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    allClasses.mockResolvedValue(left);
    await save();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Class 1' })).not.toBeInTheDocument());
  };
  const classesGroup = () => screen.getByRole('group', { name: inEnglish('eventHolidayClasses') });
  const sentTwice = () => api.create.mock.calls[1]![0] as Record<string, unknown>;

  it('does not make it every class’s when the only class ticked is gone', async () => {
    await refusedForClassOne();
    await save();

    expect(within(classesGroup()).getByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    expect(api.create).toHaveBeenCalledOnce();

    await tick({ label: 'Class 2' });
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
    expect(sentTwice()).toMatchObject({ holidayPredefinedClassIds: ['pc2'] });
  });

  it('keeps the keyboard in the classes when the one it was on is taken out of the list', async () => {
    api.create.mockRejectedValueOnce(
      refused(422, 'REFERENCE_INACTIVE', [
        { field: 'holidayPredefinedClassIds[0]', code: 'REFERENCE_INACTIVE', message: 'inactive' },
      ]),
    );
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    let arrive: (classes: typeof CLASSES) => void = () => {};
    allClasses.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    await save();
    // The refusal is shown, on the class it names, before the list is read again.
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Class 1' })).toHaveFocus());

    await act(async () => arrive(CLASSES.slice(1)));
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Class 1' })).not.toBeInTheDocument());

    await waitFor(() => expect(classesGroup()).toContainElement(document.activeElement as HTMLElement));
  });

  it('lets it be every class’s once a class is ticked and unticked', async () => {
    await refusedForClassOne();
    await tick({ label: 'Class 2' });
    await tick({ label: 'Class 2' });
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
    expect(sentTwice()).toMatchObject({ holidayPredefinedClassIds: [] });
  });

  it('can still be saved when no class is left to tick, by choosing whom it is for again', async () => {
    await refusedForClassOne([]);
    await save();
    expect(within(classesGroup()).getByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();

    await tick('eventHolidayForStudents');
    await tick('eventHolidayForStudents');
    expect(within(classesGroup()).queryByText(inEnglish('errorReferenceInactive'))).not.toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2));
    expect(sentTwice()).toMatchObject({ holidayPredefinedClassIds: [] });
  });

  it('moves an end that falls before a later start, and refuses one set before it', async () => {
    await openAdd();
    const later = addDays(today, 3);
    day('eventFieldStart', later);
    expect(field('eventFieldEnd')).toHaveValue(later);
    // An earlier start leaves the end where it is.
    day('eventFieldStart', today);
    expect(field('eventFieldEnd')).toHaveValue(later);

    day('eventFieldEnd', addDays(today, -1));
    await fill();
    await save();
    expect(field('eventFieldEnd')).toHaveAccessibleDescription(inEnglish('errorEventEndBeforeStart'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('takes days from a year back to two years ahead', async () => {
    await openAdd();
    const first = addDays(today, -365);
    const last = addDays(today, 730);
    expect(field('eventFieldStart')).toHaveAttribute('min', first);
    expect(field('eventFieldStart')).toHaveAttribute('max', last);

    await fill();
    day('eventFieldStart', addDays(first, -1));
    await save();

    expect(field('eventFieldStart')).toHaveAccessibleDescription(
      inEnglish('webDateOutOfRange', { from: formatSchoolDate(first), to: formatSchoolDate(last) }),
    );
    expect(api.create).not.toHaveBeenCalled();
  });

  it('sends a holiday with its kind, who it is for and the classes ticked, in their order', async () => {
    await openAdd();
    await fill();
    expect(noField('eventHolidayType')).not.toBeInTheDocument();
    await tick('eventIsHoliday');
    await save();

    expect(field('eventHolidayType')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    const students = screen.getByRole('checkbox', { name: inEnglish('eventHolidayForStudents') });
    expect(students).toHaveAccessibleDescription(inEnglish('errorEventHolidayWho'));
    expect(screen.queryByRole('checkbox', { name: 'Class 1' })).not.toBeInTheDocument();
    expect(api.create).not.toHaveBeenCalled();

    await choose('eventHolidayType', '2');
    await tick('eventHolidayForStudents');
    await tick('eventHolidayForStaff');
    await tick({ label: 'Class 2' });
    await tick({ label: 'Class 1' });
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({
      isHoliday: true,
      holidayType: 2,
      holidayForStudents: true,
      holidayForStaff: true,
      holidayPredefinedClassIds: ['pc1', 'pc2'],
    });
  });

  it('sends nothing of a holiday that was switched off again, nor classes without students', async () => {
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    await tick('eventHolidayForStaff');
    await tick('eventHolidayForStudents');
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({
      holidayForStudents: false,
      holidayForStaff: true,
      holidayPredefinedClassIds: [],
    });
  });

  it('sends nothing of a holiday that is switched off', async () => {
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStaff');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    await tick('eventIsHoliday');
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({
      isHoliday: false,
      holidayType: null,
      holidayForStaff: false,
      holidayForStudents: false,
      holidayPredefinedClassIds: [],
    });
  });

  it('leaves out a class ticked and unticked again', async () => {
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    await tick({ label: 'Class 1' });
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ holidayPredefinedClassIds: [] });
  });

  it('takes no title or duration of spaces alone, and sends neither with spaces around it', async () => {
    await openAdd();
    await userEvent.type(field('eventFieldTitle'), '   ');
    await userEvent.type(field('eventFieldDuration'), '   ');
    await save();
    expect(field('eventFieldTitle')).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(field('eventFieldDuration')).toHaveAccessibleDescription(
      expect.stringContaining(inEnglish('errorFieldRequired')),
    );
    expect(api.create).not.toHaveBeenCalled();

    await userEvent.type(field('eventFieldTitle'), 'Sports Day ');
    await userEvent.type(field('eventFieldDuration'), 'Full day  ');
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ title: 'Sports Day', durationLabel: 'Full day' });
  });

  it('says only that the start is missing, not that the end is before it', async () => {
    await openAdd();
    await fill();
    day('eventFieldStart', '');
    await save();

    expect(field('eventFieldStart')).toHaveAccessibleDescription(inEnglish('chooseDate'));
    expect(field('eventFieldEnd')).not.toHaveAccessibleDescription();
  });

  it('asks for the rest of a date typed in part', async () => {
    await openAdd();
    await fill();
    Object.defineProperty(field('eventFieldEnd'), 'validity', {
      configurable: true,
      value: { badInput: true },
    });
    await save();

    expect(field('eventFieldEnd')).toHaveAccessibleDescription(inEnglish('webDateIncomplete'));
    expect(api.create).not.toHaveBeenCalled();
  });

  it('keeps a picture sent for the Society when it moves to the Institution it went through', async () => {
    signedIn.roleCode = 2;
    await openAdd();
    await fill();
    await sendPicture();
    await screen.findByRole('img', { name: inEnglish('eventPictureLabel') });
    await choose('eventScope', '2');
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ scope: 2, institutionId: 'i1', imageFileId: 'file-1' });
  });

  it('reads the Institutions again after a refusal, as one may have been withdrawn', async () => {
    api.create.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    await openAdd();
    await fill();
    await save();
    await waitFor(() => expect(institutions.list).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['assembly', 'Assembly'],
    ['celebration', 'Celebration'],
    ['cultural', 'Cultural'],
    ['exam', 'Exam'],
    ['festival', 'Festival'],
    ['holiday', 'Holiday'],
    ['meeting', 'Meeting'],
    ['science', 'Science'],
    ['sports', 'Sports'],
    ['trip', 'Trip'],
  ])('offers the app’s picture %s as %s', async (code, words) => {
    await openAdd();
    expect(within(preset()).getByRole('option', { name: words })).toHaveValue(code);
  });

  it('takes a picture of the app, or one of one’s own, the last choice winning', async () => {
    await openAdd();
    await fill();
    await choosePreset('sports');
    await sendPicture();

    expect(await screen.findByRole('img', { name: inEnglish('eventPictureLabel') })).toHaveAttribute(
      'src',
      'blob:chosen',
    );
    expect(uploadPhoto).toHaveBeenCalledExactlyOnceWith({ purpose: 10, institutionId: 'i1' }, picture);
    expect(preset()).toHaveValue('');

    await choosePreset('trip');
    expect(sentPicture()).not.toBeInTheDocument();
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ presetImageCode: 'trip', imageFileId: null });
  });

  it('sends the picture of one’s own, which can be taken off', async () => {
    await openAdd();
    await fill();
    await sendPicture();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('filesRemovePhoto') }));
    expect(sentPicture()).not.toBeInTheDocument();
    await sendPicture();
    await screen.findByRole('img', { name: inEnglish('eventPictureLabel') });
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ presetImageCode: null, imageFileId: 'file-1' });
  });

  it('waits for a picture on its way, and forgets it when a preset is chosen meanwhile', async () => {
    let arrive: (id: string) => void = () => {};
    uploadPhoto.mockImplementation(() => new Promise<string>((resolve) => (arrive = resolve)));
    await openAdd();
    await fill();
    await sendPicture();

    expect(screen.getByText(inEnglish('eventUploadingWait'))).toBeInTheDocument();
    await save();
    // Nor by the Enter key, which submits the form itself.
    fireEvent.submit(field('eventFieldTitle').closest('form')!);
    expect(api.create).not.toHaveBeenCalled();

    await choosePreset('exam');
    arrive('file-late');
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ presetImageCode: 'exam', imageFileId: null });
  });

  it('forgets a picture on its way when the Institution it goes through changes', async () => {
    let arrive: (id: string) => void = () => {};
    uploadPhoto.mockImplementation(() => new Promise<string>((resolve) => (arrive = resolve)));
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openAdd();
    await fill();
    await choose('eventFieldInstitution', 'i2');
    await sendPicture();
    await choose('eventFieldInstitution', 'i1');
    await act(async () => arrive('file-late'));
    await save();

    await waitFor(() => expect(api.create).toHaveBeenCalledOnce());
    expect(created()).toMatchObject({ institutionId: 'i1', imageFileId: null });
  });

  it('asks for the Institution before a picture, and lets the picture go when it changes', async () => {
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openAdd();
    expect(screen.getByText(inEnglish('eventPictureChooseInstitution'))).toBeInTheDocument();
    expect(noButton('filesAddPhoto')).not.toBeInTheDocument();

    await choose('eventFieldInstitution', 'i2');
    await sendPicture();
    await screen.findByRole('img', { name: inEnglish('eventPictureLabel') });
    expect(uploadPhoto).toHaveBeenCalledWith({ purpose: 10, institutionId: 'i2' }, picture);

    await choose('eventFieldInstitution', 'i1');
    expect(sentPicture()).not.toBeInTheDocument();
  });

  it('keeps a picture sent for the Society while the Institution it went through stays', async () => {
    signedIn.roleCode = 2;
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openAdd();
    await sendPicture();
    await screen.findByRole('img', { name: inEnglish('eventPictureLabel') });

    // One Institution, none chosen yet: the picture has nowhere to belong.
    await choose('eventScope', '2');
    expect(sentPicture()).not.toBeInTheDocument();
  });

  it('says why a picture did not arrive', async () => {
    uploadPhoto.mockRejectedValue(refused(413, 'FILE_TOO_LARGE'));
    await openAdd();
    await sendPicture();
    expect(await screen.findByText(inEnglish('errorFileTooLarge'))).toBeInTheDocument();
  });

  it.each([
    ['endDate', 'OUT_OF_RANGE', 'eventFieldEnd', 'errorEventEndBeforeStart'],
    ['institutionId', 'INVALID_VALUE', 'eventFieldInstitution', 'errorEventPictureInstitution'],
    ['institutionId', 'REFERENCE_INACTIVE', 'eventFieldInstitution', 'errorReferenceInactive'],
  ] as const)('says a refusal of %s %s under its field', async (name, code, label, words) => {
    api.create.mockRejectedValue(fieldRefused(name, code));
    await openAdd();
    await fill();
    await save();

    await waitFor(() => expect(field(label)).toHaveAccessibleDescription(inEnglish(words)));
  });

  it('keeps the server’s words for a refusal the app words none of', async () => {
    api.create.mockRejectedValue(fieldRefused('title', 'TOO_LONG', 'Too long.'));
    await openAdd();
    await fill();
    await save();
    await waitFor(() => expect(field('eventFieldTitle')).toHaveAccessibleDescription('Too long.'));
  });

  it('says a class taken away under the classes, reading them again', async () => {
    api.create.mockRejectedValue(
      refused(422, 'REFERENCE_INACTIVE', [
        { field: 'holidayPredefinedClassIds[0]', code: 'REFERENCE_INACTIVE', message: 'inactive' },
      ]),
    );
    await openAdd();
    await fill();
    await tick('eventIsHoliday');
    await choose('eventHolidayType', '1');
    await tick('eventHolidayForStudents');
    await tick({ label: 'Class 1' });
    allClasses.mockResolvedValue(CLASSES.slice(1));
    await save();

    const group = screen.getByRole('group', { name: inEnglish('eventHolidayClasses') });
    expect(await within(group).findByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Class 1' })).not.toBeInTheDocument());
    // Said until the classes are changed.
    await tick({ label: 'Class 2' });
    expect(within(group).queryByText(inEnglish('errorReferenceInactive'))).not.toBeInTheDocument();
  });

  it('keeps the server’s words for a value refused on any other field than the Institution', async () => {
    api.create.mockRejectedValue(fieldRefused('title', 'INVALID_VALUE', 'Not that title.'));
    await openAdd();
    await fill();
    await save();
    await waitFor(() => expect(field('eventFieldTitle')).toHaveAccessibleDescription('Not that title.'));
  });

  it('says a refusal of the picture under it, until the picture is taken off', async () => {
    api.create.mockRejectedValue(fieldRefused('imageFileId', 'INVALID_VALUE', 'Not that picture.'));
    await openAdd();
    await fill();
    await sendPicture();
    await screen.findByRole('img', { name: inEnglish('eventPictureLabel') });
    await save();
    expect(await screen.findByText('Not that picture.')).toBeInTheDocument();

    await userEvent.click(button('filesRemovePhoto'));
    expect(screen.queryByText('Not that picture.')).not.toBeInTheDocument();
  });

  it.each([
    ['SCOPE_NOT_ALLOWED', 403, 'errorEventScopeNotAllowed'],
    ['FILE_NOT_READY', 422, 'errorFileNotArrived'],
    ['REFERENCE_INACTIVE', 422, 'errorReferenceInactive'],
  ] as const)('says %s above the buttons, and can be sent again', async (code, status, words) => {
    api.create.mockRejectedValueOnce(refused(status, code));
    await openAdd();
    await fill();
    await save();

    expect(await screen.findByText(inEnglish(words))).toBeInTheDocument();
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledTimes(2);
  });

  it('sends one event for a double press', async () => {
    api.create.mockImplementation(() => new Promise(() => {}));
    await openAdd();
    await fill();
    fireEvent.click(button('formSave'));
    fireEvent.click(button('formSave'));
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create).toHaveBeenCalledOnce();
  });
});

describe('changing an event', () => {
  const stored: Partial<SchoolEvent> = {
    description: 'Songs and a play.',
    audience: 2,
    image: { id: 'old', url: 'https://files.test/day.jpg' },
    isHoliday: true,
    holidayType: 3,
    holidayForStudents: true,
    holidayPredefinedClassIds: ['pc2', 'gone'],
  };

  it('starts from what is stored and sends it with the version that was read', async () => {
    await openEdit(stored);
    expect(field('eventFieldTitle')).toHaveValue('Annual Day');
    expect(field('eventFieldVenue')).toHaveValue('Main ground');
    expect(field('eventAudience')).toHaveValue('2');
    expect(screen.getByRole('checkbox', { name: 'Class 2' })).toBeChecked();
    expect(sentPicture()).toHaveAttribute('src', 'https://files.test/day.jpg');
    // Where it belongs is changed on the event itself.
    expect(noField('eventScope')).not.toBeInTheDocument();
    expect(noField('eventFieldInstitution')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: inEnglish('cancel') })).toHaveAttribute(
      'href',
      '/school/events/view?id=ev1',
    );

    await userEvent.clear(field('eventFieldVenue'));
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/events/view?id=ev1'));
    expect(api.update).toHaveBeenCalledExactlyOnceWith('ev1', {
      version: 3,
      title: 'Annual Day',
      startDate: today,
      endDate: today,
      durationLabel: 'Evening programme',
      description: 'Songs and a play.',
      venue: null,
      audience: 2,
      presetImageCode: null,
      imageFileId: 'old',
      isHoliday: true,
      holidayType: 3,
      holidayForStudents: true,
      holidayForStaff: false,
    });
  });

  it.each([[['gone']], [['pc2', 'gone']]])(
    'leaves untouched classes as they are stored, also ones no longer offered: %o',
    async (holidayPredefinedClassIds) => {
      await openEdit({ ...stored, holidayPredefinedClassIds });
      // Ticked and unticked again is untouched.
      await tick({ label: 'Class 1' });
      await tick({ label: 'Class 1' });
      await save();
      await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
      expect(api.update.mock.calls[0]![1]).not.toHaveProperty('holidayPredefinedClassIds');
    },
  );

  it.each([
    ['Class 1', ['pc1', 'pc2']],
    ['Class 2', []],
  ])('sends the classes once %s is touched, only ones it offers', async (label, sent) => {
    await openEdit(stored);
    await tick({ label });
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ holidayPredefinedClassIds: sent });
  });

  it('sends the classes when one is swapped for another', async () => {
    await openEdit({ ...stored, holidayPredefinedClassIds: ['pc2'] });
    // As many ticked as are stored, but not the same ones.
    await tick({ label: 'Class 2' });
    await tick({ label: 'Class 1' });
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ holidayPredefinedClassIds: ['pc1'] });
  });

  it('does not make it every class’s when the class ticked for a stored one is gone', async () => {
    api.update.mockRejectedValueOnce(
      refused(422, 'REFERENCE_INACTIVE', [
        { field: 'holidayPredefinedClassIds[0]', code: 'REFERENCE_INACTIVE', message: 'inactive' },
      ]),
    );
    await openEdit({ ...stored, holidayPredefinedClassIds: ['pc2'] });
    await tick({ label: 'Class 2' });
    await tick({ label: 'Class 1' });
    allClasses.mockResolvedValue(CLASSES.slice(1));
    await save();
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Class 1' })).not.toBeInTheDocument());
    await save();

    const group = screen.getByRole('group', { name: inEnglish('eventHolidayClasses') });
    expect(within(group).getByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    expect(api.update).toHaveBeenCalledOnce();
  });

  it('takes the stored picture off, and sends a new one through the event’s Institution', async () => {
    await openEdit(stored);
    await userEvent.click(button('filesRemovePhoto'));
    expect(sentPicture()).not.toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ imageFileId: null });
    await sendPicture();
    expect(uploadPhoto).toHaveBeenCalledWith({ purpose: 10, institutionId: 'i1' }, picture);
  });

  it('keeps days outside what a new event takes, when the event has them', async () => {
    const old = addDays(today, -900);
    await openEdit({ startDate: old, endDate: old });
    expect(field('eventFieldStart')).toHaveAttribute('min', old);
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
  });

  it('sends a new picture through the event’s own Institution, not the first there is', async () => {
    signedIn.roleCode = 2;
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openEdit({ institutionId: 'i2' });
    await sendPicture();
    expect(uploadPhoto).toHaveBeenCalledWith({ purpose: 10, institutionId: 'i2' }, picture);
  });

  it('takes an end further ahead than a new event’s, when the event has it', async () => {
    const far = addDays(today, 900);
    await openEdit({ endDate: far });
    expect(field('eventFieldEnd')).toHaveAttribute('max', far);
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
  });

  it('asks the server on opening, whatever was read a moment ago', async () => {
    const client = newClient();
    client.setQueryData(['school', 'events', 'one', 'ev1'], event({ version: 1 }));
    window.history.replaceState(null, '', '/school/events/edit?id=ev1');
    show(EventEditScreen, client);
    await screen.findByRole('button', { name: inEnglish('formSave') });
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ version: 3 });
  });

  it('waits for the Institutions for an event of the whole Society', async () => {
    signedIn.roleCode = 2;
    institutions.list.mockReturnValue(new Promise(() => {}));
    api.get.mockResolvedValue(event({ scope: 1, institutionId: null }));
    open('/school/events/edit?id=ev1', EventEditScreen);
    // The event and the classes have arrived by then.
    await screen.findByRole('link', { name: 'Annual Day' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(noButton('formSave')).not.toBeInTheDocument();
  });

  it('does not wait for them for an Institution’s own event', async () => {
    institutions.list.mockReturnValue(new Promise(() => {}));
    await openEdit();
    expect(button('formSave')).toBeInTheDocument();
  });

  it('can be sent again after a refusal', async () => {
    api.update.mockRejectedValueOnce(refused(422, 'REFERENCE_INACTIVE'));
    await openEdit();
    await save();
    expect(await screen.findByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.update).toHaveBeenCalledTimes(2);
  });

  it('leads back to the event’s own month', async () => {
    await openEdit({ startDate: '2027-03-05', endDate: '2027-03-05' });
    expect(screen.getByRole('link', { name: inEnglish('eventsTitle') })).toHaveAttribute(
      'href',
      '/school/events?month=2027-03',
    );
  });

  it('has the month lists, Home and the students’ days read again, and keeps the saved event', async () => {
    const client = await openEdit();
    seedElsewhere(client);
    await save();

    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    await waitFor(() => expect(readAgain(client)).toEqual([true, true, true]));
    expect(client.getQueryData(['school', 'events', 'one', 'ev1'])).toMatchObject({ version: 4 });
  });

  it('keeps what was saved against a read of the event that was already on its way', async () => {
    const client = await openEdit();
    let arrive: (stored: SchoolEvent) => void = () => {};
    api.get.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    void client.invalidateQueries({ queryKey: ['school', 'events', 'one', 'ev1'] });

    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    await act(async () => arrive(event()));

    expect(client.getQueryData(['school', 'events', 'one', 'ev1'])).toMatchObject({ version: 4 });
  });

  it('sends a picture for a Society event through one of the Owner’s Institutions', async () => {
    signedIn.roleCode = 2;
    await openEdit({ scope: 1, institutionId: null });
    await sendPicture();
    expect(uploadPhoto).toHaveBeenCalledWith({ purpose: 10, institutionId: 'i1' }, picture);
  });

  it('says an Admin cannot change one of the whole Society', async () => {
    api.get.mockResolvedValue(event({ scope: 1, institutionId: null, canEdit: false }));
    open('/school/events/edit?id=ev1', EventEditScreen);
    expect(await screen.findByText(inEnglish('errorEventScopeNotAllowed'))).toBeInTheDocument();
    expect(noButton('formSave')).not.toBeInTheDocument();
  });

  it('says an event that is gone is gone', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    open('/school/events/edit?id=ev1', EventEditScreen);
    expect(await screen.findByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
  });

  it('keeps the keyboard when the event is read at the second try', async () => {
    api.get.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    open('/school/events/edit?id=ev1', EventEditScreen);
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await screen.findByRole('button', { name: inEnglish('formSave') });
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('starts over from what someone else saved', async () => {
    api.update.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await openEdit();
    api.get.mockResolvedValue(event({ title: 'Annual Day 2', version: 9 }));
    await userEvent.type(field('eventFieldVenue'), ' east');
    await save();

    await userEvent.click(await screen.findByRole('button', { name: inEnglish('institutionReload') }));
    await waitFor(() => expect(field('eventFieldTitle')).toHaveValue('Annual Day 2'));
    api.update.mockResolvedValue(event({ version: 10 }));
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(2));
    expect(api.update.mock.calls[1]![1]).toMatchObject({ version: 9, venue: 'Main ground' });
  });

  it('saves on the version the form started from, whatever is read meanwhile', async () => {
    const client = await openEdit();
    api.get.mockResolvedValue(event({ title: 'Changed by someone else', version: 9 }));
    await act(() => client.invalidateQueries());
    // Drawn with what was read.
    await screen.findByRole('link', { name: 'Changed by someone else' });
    await save();

    await waitFor(() => expect(api.update).toHaveBeenCalledOnce());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ version: 3, title: 'Annual Day' });
  });

  it('gives way to the event being gone when the save finds it so', async () => {
    api.update.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openEdit();
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await save();
    await waitFor(() => expect(noButton('formSave')).not.toBeInTheDocument());
    expect(screen.getByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
    // The keyboard was on Save, which went with the form.
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});

describe('what is done with one event', () => {
  it('offers nothing to someone who may not change it', async () => {
    await openDetail({ canEdit: false });
    expect(screen.queryByRole('link', { name: inEnglish('eventEdit') })).not.toBeInTheDocument();
    expect(noButton('eventDelete')).not.toBeInTheDocument();
    expect(noButton('eventScopeChange')).not.toBeInTheDocument();
  });

  it('leaves where it belongs to an Owner', async () => {
    await openDetail();
    expect(screen.getByRole('link', { name: inEnglish('eventEdit') })).toHaveAttribute(
      'href',
      '/school/events/edit?id=ev1',
    );
    expect(noButton('eventScopeChange')).not.toBeInTheDocument();
  });

  const dialog = () => within(screen.getByRole('dialog'));
  const confirm = () =>
    userEvent.click(dialog().getByRole('button', { name: inEnglish('eventDeleteConfirm') }));

  it('deletes it after asking, and goes to its month', async () => {
    await openDetail({ startDate: '2027-03-05', endDate: '2027-03-05' });
    await userEvent.click(button('eventDelete'));
    expect(dialog().getByText(inEnglish('eventDeleteMessage'))).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    await confirm();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/school/events?month=2027-03'));
    expect(api.remove).toHaveBeenCalledExactlyOnceWith('ev1');
    expect(await screen.findByText(inEnglish('eventDeleted'))).toBeInTheDocument();
    // The page that is closing does not ask for what was just deleted.
    expect(api.get).toHaveBeenCalledOnce();
  });

  it('has the month lists, Home and the students’ days read again once it is deleted', async () => {
    const client = await openDetail();
    seedElsewhere(client);
    await userEvent.click(button('eventDelete'));
    await confirm();
    await waitFor(() => expect(readAgain(client)).toEqual([true, true, true]));
  });

  it('can be deleted at the second try', async () => {
    api.remove.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await openDetail();
    await userEvent.click(button('eventDelete'));
    await confirm();
    await dialog().findByRole('alert');
    await confirm();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.remove).toHaveBeenCalledTimes(2);
  });

  it('keeps saying why, when the event has been taken out of the person’s hands', async () => {
    api.remove.mockRejectedValue(refused(403, 'SCOPE_NOT_ALLOWED'));
    await openDetail();
    // An Owner has just moved it to the Society.
    api.get.mockResolvedValue(event({ scope: 1, institutionId: null, canEdit: false }));
    await userEvent.click(button('eventDelete'));
    await confirm();

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: inEnglish('eventEdit') })).not.toBeInTheDocument(),
    );
    expect(dialog().getByText(inEnglish('errorEventScopeNotAllowed'))).toBeInTheDocument();

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(noButton('eventDelete')).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('sends one delete, however often it is confirmed', async () => {
    await openDetail();
    await userEvent.click(button('eventDelete'));
    await confirm();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    // The page is still on screen while the list is on its way.
    await confirm();
    expect(api.remove).toHaveBeenCalledOnce();
  });

  it('says why it could not be deleted, and starts clean the next time', async () => {
    api.remove.mockRejectedValue(refused(403, 'SCOPE_NOT_ALLOWED'));
    await openDetail();
    await userEvent.click(button('eventDelete'));
    await confirm();
    expect(await dialog().findByText(inEnglish('errorEventScopeNotAllowed'))).toBeInTheDocument();

    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    await userEvent.click(button('eventDelete'));
    expect(dialog().queryByText(inEnglish('errorEventScopeNotAllowed'))).not.toBeInTheDocument();
  });

  it('shows an event already deleted as gone', async () => {
    api.remove.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openDetail();
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await userEvent.click(button('eventDelete'));
    await confirm();
    expect(await screen.findByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
    expect(noButton('eventDelete')).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  const openMove = async (overrides: Partial<SchoolEvent> = {}) => {
    signedIn.roleCode = 2;
    institutions.list.mockResolvedValue([SCHOOL, COLLEGE]);
    await openDetail(overrides);
    await userEvent.click(button('eventScopeChange'));
    await screen.findByRole('dialog');
    return dialog().findByRole('combobox', { name: inEnglish('eventScope') });
  };
  const move = () => userEvent.click(dialog().getByRole('button', { name: inEnglish('eventSave') }));
  const institutionChoice = () =>
    dialog().getByLabelText(new RegExp(`^${inEnglish('eventFieldInstitution')}`));

  it('moves it from one Institution to the whole Society', async () => {
    const scope = await openMove();
    expect(scope).toHaveValue('2');
    expect(scope).toHaveFocus();
    expect(institutionChoice()).toHaveValue('i1');

    await userEvent.selectOptions(scope, '1');
    await move();

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.move).toHaveBeenCalledExactlyOnceWith('ev1', { version: 3, scope: 1 });
    expect(await screen.findByText(inEnglish('eventSaved'))).toBeInTheDocument();
  });

  it('moves on the version the dialog was opened on, whatever is read meanwhile', async () => {
    signedIn.roleCode = 2;
    const client = await openDetail();
    await userEvent.click(button('eventScopeChange'));
    const scope = await dialog().findByRole('combobox', { name: inEnglish('eventScope') });
    api.get.mockResolvedValue(event({ version: 9 }));
    await act(() => client.invalidateQueries());
    await userEvent.selectOptions(scope, '1');
    await move();

    await waitFor(() => expect(api.move).toHaveBeenCalledExactlyOnceWith('ev1', { version: 3, scope: 1 }));
  });

  it('asks which Institution, when it moves from the Society', async () => {
    const scope = await openMove({ scope: 1, institutionId: null });
    await userEvent.selectOptions(scope, '2');
    await move();
    expect(institutionChoice()).toHaveAccessibleDescription(inEnglish('errorFieldRequired'));
    expect(api.move).not.toHaveBeenCalled();

    await userEvent.selectOptions(institutionChoice(), 'i2');
    await move();
    await waitFor(() =>
      expect(api.move).toHaveBeenCalledExactlyOnceWith('ev1', {
        version: 3,
        scope: 2,
        institutionId: 'i2',
      }),
    );
  });

  it('says under the Institution that the picture belongs to another', async () => {
    api.move.mockRejectedValue(fieldRefused('institutionId', 'INVALID_VALUE'));
    await openMove();
    await userEvent.selectOptions(institutionChoice(), 'i2');
    await move();

    await waitFor(() =>
      expect(institutionChoice()).toHaveAccessibleDescription(inEnglish('errorEventPictureInstitution')),
    );
  });

  it('sends nothing more over what someone else saved, and offers to read the event again', async () => {
    api.move.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await openMove();
    await move();

    const again = await dialog().findByRole('button', { name: inEnglish('eventScopeReload') });
    expect(dialog().getByRole('button', { name: inEnglish('eventSave') })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await move();
    expect(api.move).toHaveBeenCalledOnce();
    await userEvent.click(again);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows an event gone by the time it is moved, keeping the keyboard on the page', async () => {
    api.move.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openMove();
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await move();

    expect(await screen.findByText(inEnglish('errorEventNotFound'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });

  it('offers to read the event again when the move finds it gone and it can still be read', async () => {
    api.move.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await openMove();
    await move();
    expect(await dialog().findByRole('button', { name: inEnglish('eventScopeReload') })).toBeInTheDocument();
  });

  it('lets go of what it asked about the Institution when the scope changes', async () => {
    const scope = await openMove({ scope: 1, institutionId: null });
    await userEvent.selectOptions(scope, '2');
    await move();
    await userEvent.selectOptions(scope, '1');
    await userEvent.selectOptions(scope, '2');
    expect(institutionChoice()).not.toHaveAccessibleDescription();
  });

  it('offers to read the Institutions again', async () => {
    signedIn.roleCode = 2;
    institutions.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await openDetail();
    await userEvent.click(button('eventScopeChange'));
    await userEvent.click(await dialog().findByRole('button', { name: inEnglish('retry') }));
    expect(await dialog().findByRole('combobox', { name: inEnglish('eventScope') })).toBeInTheDocument();
  });
});

describe('the writes of events', () => {
  it('go where API design 10.26 has them', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const events = createEventsApi({ data } as unknown as ApiClient);
    const fields = { title: 'x' } as EventFields;

    await events.create({ ...fields, scope: 1 });
    await events.update('a/b', { ...fields, version: 2 });
    await events.remove('a/b');
    await events.move('a/b', { version: 2, scope: 2, institutionId: 'i1' });

    expect(data.mock.calls).toEqual([
      ['events', { method: 'POST', body: { title: 'x', scope: 1 } }],
      ['events/a%2Fb', { method: 'PATCH', body: { title: 'x', version: 2 } }],
      ['events/a%2Fb', { method: 'DELETE' }],
      ['events/a%2Fb/scope', { method: 'POST', body: { version: 2, scope: 2, institutionId: 'i1' } }],
    ]);
  });
});
