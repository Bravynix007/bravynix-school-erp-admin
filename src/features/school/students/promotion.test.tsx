import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { inEnglish, WordsProvider } from '@/words/words';
import { laterYears, likelyTarget } from './promotion';
import { StudentScreen } from './student-screen';
import { createStudentsApi } from './students-api';
import { StudentsScreen } from './students-screen';
import type { Student } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), promote: vi.fn(), promoteClass: vi.fn() }));
vi.mock('./students-api', async (original) => ({ ...(await original<object>()), studentsApi: api }));

const institutions = vi.hoisted(() => vi.fn());
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: { list: institutions } }));
const years = vi.hoisted(() => vi.fn());
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: { list: years } }));
const classes = vi.hoisted(() => vi.fn());
vi.mock('../classes/classes-api', () => ({ classesApi: { list: classes } }));
const sections = vi.hoisted(() => vi.fn());
vi.mock('../sections/sections-api', () => ({ sectionsApi: { list: sections } }));
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list: vi.fn(async () => []) } }));
vi.mock('@/lib/files/use-file-link', () => ({ useFileLink: () => undefined }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const YEARS = [
  { id: 'y3', name: '2028-29', startDate: '2028-06-01', isCurrent: false },
  { id: 'y2', name: '2027-28', startDate: '2027-06-01', isCurrent: false },
  { id: 'y1', name: '2026-27', startDate: '2026-06-01', isCurrent: true },
  { id: 'y0', name: '2025-26', startDate: '2025-06-01', isCurrent: false },
];

const PLACEMENT = {
  academicYearId: 'y1',
  classId: 'c5',
  sectionId: 's5a',
  rollNumber: '12',
  startDate: '2026-06-01',
};

function student(change: Partial<Student> = {}): Student {
  return {
    id: 'st1',
    institutionId: 'i1',
    admissionNo: null,
    firstName: 'Asha',
    lastName: 'Rao',
    gender: null,
    dateOfBirth: null,
    bloodGroup: null,
    nationality: null,
    photoFileId: null,
    admissionDate: null,
    contactEmail: null,
    mobile: null,
    alternateNumber: null,
    address: { line1: null, line2: null, countryId: null, stateId: null, cityId: null, pincode: null },
    placement: PLACEMENT,
    guardians: [],
    identity: { aadhaarMasked: null, birthCertificateNumber: null },
    isBlocked: false,
    status: 1,
    version: 4,
    ...change,
  };
}

const refused = (status: number, code: string, field?: string) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    field ? [{ field, code, message: 'as the server says' }] : [],
  );

function show(screenOf: 'list' | 'one') {
  window.history.replaceState(
    null,
    '',
    screenOf === 'list' ? '/school/students' : '/school/students/view?id=st1',
  );
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>{screenOf === 'list' ? <StudentsScreen /> : <StudentScreen />}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return {
    queryClient,
    // What a read settles to is told to the screen on the next tick.
    reread: () =>
      act(async () => {
        await queryClient.invalidateQueries();
        await new Promise((resolve) => setTimeout(resolve));
      }),
  };
}

const dialog = () => screen.getByRole('dialog');
/** The question over the form. */
const question = () => screen.getAllByRole('dialog').at(-1)!;
const press = (name: string, scope: HTMLElement = document.body) =>
  userEvent.click(within(scope).getByRole('button', { name }));
const half = (name: string) => within(within(dialog()).getByRole('group', { name }));
const to = (label: RegExp) => half('Promote to').getByLabelText<HTMLSelectElement>(label);
const from = (label: RegExp) => half('Promote from').getByLabelText<HTMLSelectElement>(label);
const submit = () => within(dialog()).getByRole('button', { name: 'Promote' });
const banner = () =>
  waitFor(() => {
    const said = within(dialog())
      .getAllByRole('alert')
      .filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });

/** The student's profile, with the form open and its choices read. */
async function promoteOne() {
  const shown = show('one');
  await userEvent.click(await screen.findByRole('button', { name: 'Promote' }));
  await within(dialog()).findByRole('group', { name: 'Promote to' });
  return shown;
}

/** The list, with the form for a class open and its choices read. */
async function promoteClass() {
  const shown = show('list');
  await userEvent.click(await screen.findByRole('button', { name: 'Promote a class' }));
  await within(dialog()).findByRole('group', { name: 'Promote from' });
  return shown;
}

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  institutions.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  years.mockResolvedValue(YEARS);
  classes.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 2 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
  ]);
  sections.mockImplementation(async (classId: string) =>
    classId === 'c5'
      ? [
          { id: 's5a', displayName: 'A' },
          { id: 's5b', displayName: 'B' },
        ]
      : [{ id: 's6a', displayName: 'A' }],
  );
  api.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } });
  api.get.mockResolvedValue(student());
  api.promote.mockResolvedValue({ data: student(), warnings: [] });
  api.promoteClass.mockResolvedValue({ data: { promotedCount: 30, skipped: [] }, warnings: [] });
});

describe('where a promotion goes', () => {
  it('is a year that begins later, the earliest first', () => {
    const later = (id: string) => laterYears(YEARS as never, id).map((year) => year.id);

    expect(later('y1')).toEqual(['y2', 'y3']);
    expect(later('y3')).toEqual([]);
  });

  it('proposes the next year and class, the same class after the last, and no section', () => {
    const list = [{ id: 'c5' }, { id: 'c6' }];

    expect(likelyTarget(YEARS as never, list, 'y1', 'c5')).toEqual({
      yearId: 'y2',
      classId: 'c6',
      sectionId: '',
    });
    expect(likelyTarget(YEARS as never, list, 'y3', 'c6')).toEqual({
      yearId: '',
      classId: 'c6',
      sectionId: '',
    });
    expect(likelyTarget(YEARS as never, list, 'y1', 'gone').classId).toBe('');
  });
});

describe('promoting one student', () => {
  it('goes to the section chosen, keeping the roll number, and says so', async () => {
    api.promote.mockResolvedValue({ data: student(), warnings: ['SECTION_OVER_CAPACITY', 'NEW_ONE'] });
    await promoteOne();

    expect(dialog()).toHaveTextContent('Asha Rao · Class 5 · A · Roll 12');
    expect(to(/^Academic year/)).toHaveValue('y2');
    expect(to(/^Class/)).toHaveValue('c6');
    expect(to(/^Section/)).toHaveValue('');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());

    expect(api.promote).toHaveBeenCalledExactlyOnceWith('st1', {
      toAcademicYearId: 'y2',
      toClassId: 'c6',
      toSectionId: 's6a',
    });
    expect(await within(dialog()).findByText('Asha Rao promoted to Class 6 · A')).toBeInTheDocument();
    expect(within(dialog()).getAllByRole('listitem')).toHaveLength(1);
    expect(dialog()).toHaveTextContent('The section is now over its capacity.');

    await press('Done', dialog());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('sends a roll number that was changed, and drops the section with the class', async () => {
    await promoteOne();
    await userEvent.selectOptions(to(/^Section/), 's6a');

    await userEvent.selectOptions(to(/^Class/), 'c5');
    expect(to(/^Section/)).toHaveValue('');
    await userEvent.selectOptions(to(/^Section/), 's5b');
    await userEvent.selectOptions(to(/^Academic year/), 'y3');
    await userEvent.clear(within(dialog()).getByLabelText('Roll number'));
    await userEvent.type(within(dialog()).getByLabelText('Roll number'), ' 7 ');
    await userEvent.click(submit());

    expect(api.promote).toHaveBeenCalledExactlyOnceWith('st1', {
      toAcademicYearId: 'y3',
      toClassId: 'c5',
      toSectionId: 's5b',
      rollNumber: '7',
    });
  });

  it('asks before the final class is completed, and stays to say it though the student leaves', async () => {
    await promoteOne();
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: 'Completes the final class' }));
    expect(within(dialog()).queryByLabelText(/^Section/)).toBeNull();

    await userEvent.click(submit());
    expect(question()).toHaveTextContent('Complete the final class?');
    expect(question()).toHaveTextContent(inEnglish('promotionConfirmCompletes'));
    // It cannot be undone, so the keyboard starts on the way out.
    expect(within(question()).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await press('Cancel', question());
    expect(api.promote).not.toHaveBeenCalled();

    api.get.mockResolvedValue(student({ status: 0, placement: null }));
    await userEvent.click(submit());
    await press('Promote', question());

    expect(api.promote).toHaveBeenCalledExactlyOnceWith('st1', {
      toAcademicYearId: null,
      toClassId: null,
      toSectionId: null,
    });
    expect(await screen.findByText('Deactivated')).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Asha Rao completed the final class');
    await press('Done', dialog());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says why it was refused, under the field or above the buttons', async () => {
    api.promote.mockRejectedValueOnce(refused(409, 'ROLL_NUMBER_TAKEN', 'rollNumber'));
    api.promote.mockRejectedValueOnce(refused(409, 'ALREADY_ENROLLED'));
    await promoteOne();
    await userEvent.selectOptions(to(/^Section/), 's6a');

    await userEvent.click(submit());
    await waitFor(() =>
      expect(within(dialog()).getByLabelText('Roll number')).toHaveAccessibleDescription(
        /Another student in this section/,
      ),
    );

    await userEvent.click(submit());
    expect(await banner()).toHaveTextContent(/already/i);
  });

  it('offers another try when the years cannot be read', async () => {
    years.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('one');
    await userEvent.click(await screen.findByRole('button', { name: 'Promote' }));

    await userEvent.click(await within(dialog()).findByRole('button', { name: 'Try again' }));

    expect(await within(dialog()).findByRole('group', { name: 'Promote to' })).toBeInTheDocument();
    // The button that was pressed is gone: the keyboard stays in the dialog.
    await waitFor(() => expect(dialog()).toContainElement(document.activeElement as HTMLElement));
  });

  it.each([
    ['TARGET_YEAR_NOT_AFTER_SOURCE', 'errorPromotionYearNotAfter'],
    ['TARGET_CLASS_BELOW_SOURCE', 'errorPromotionClassBelow'],
    ['NOT_FINAL_CLASS', 'errorPromotionNotFinalClass'],
    ['ALREADY_ENROLLED', 'errorPromotionAlreadyEnrolled'],
    ['BATCH_TOO_LARGE', 'errorPromotionTooLarge'],
    ['ROLL_NUMBER_TAKEN', 'errorRollNumberTaken'],
    ['SECTION_NOT_IN_CLASS', 'errorSectionNotInClass'],
    ['YEAR_NOT_ACTIVE', 'errorStudentYearNotActive'],
    ['INACTIVE_SECTION', 'errorInactiveSection'],
    ['NO_CURRENT_PLACEMENT', 'errorNoCurrentPlacement'],
    ['NOT_FOUND', 'errorPromotionNotFound'],
  ] as const)('says %s in the app’s words', async (code, word) => {
    api.promote.mockRejectedValueOnce(refused(409, code));
    await promoteOne();
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());

    expect(await banner()).toHaveTextContent(inEnglish(word));
  });
});

describe('promoting a class', () => {
  it('takes every section of the current year’s first class, after asking', async () => {
    api.promoteClass.mockResolvedValue({
      data: {
        promotedCount: 28,
        skipped: [
          { studentId: 'a', reason: 'ALREADY_ENROLLED' },
          { studentId: 'b', reason: 'ALREADY_ENROLLED' },
          { studentId: 'c', reason: 'NOT_IN_SOURCE' },
        ],
      },
      warnings: [],
    });
    await promoteClass();

    expect(from(/^Academic year/)).toHaveValue('y1');
    expect(from(/^Class/)).toHaveValue('c5');
    expect(from(/^Section/)).toHaveValue('');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());
    expect(question()).toHaveTextContent('Promote to Class 6 · A?');
    expect(question()).toHaveTextContent(inEnglish('promotionConfirmGroup'));
    expect(within(question()).getByRole('button', { name: 'Cancel' })).not.toHaveFocus();
    expect(api.promoteClass).not.toHaveBeenCalled();
    await press('Promote', question());

    expect(api.promoteClass).toHaveBeenCalledExactlyOnceWith(
      {
        institutionId: 'i1',
        fromAcademicYearId: 'y1',
        fromClassId: 'c5',
        fromSectionId: null,
        toAcademicYearId: 'y2',
        toClassId: 'c6',
        toSectionId: 's6a',
        keepRollNumbers: true,
      },
      expect.any(String),
    );
    expect(await within(dialog()).findByText('28 students promoted to Class 6 · A')).toBeInTheDocument();
    expect(
      within(dialog())
        .getAllByRole('listitem')
        .map((note) => note.textContent),
    ).toEqual([
      '1 student is not an active student of this class or section, and was left.',
      '2 students already have a place in the new year, and were left where they are.',
    ]);
  });

  it('proposes the target again for another source, and sends one section numbered again', async () => {
    await promoteClass();
    await userEvent.selectOptions(from(/^Academic year/), 'y2');
    expect(to(/^Academic year/)).toHaveValue('y3');
    await userEvent.selectOptions(from(/^Class/), 'c6');
    expect(to(/^Class/)).toHaveValue('c6');
    await userEvent.selectOptions(from(/^Section/), 's6a');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: 'Keep roll numbers' }));
    await userEvent.click(submit());
    await press('Promote', question());

    expect(api.promoteClass.mock.lastCall![0]).toMatchObject({
      fromAcademicYearId: 'y2',
      fromClassId: 'c6',
      fromSectionId: 's6a',
      toAcademicYearId: 'y3',
      keepRollNumbers: false,
    });
  });

  it('cannot go anywhere from the last year', async () => {
    await promoteClass();
    await userEvent.selectOptions(from(/^Academic year/), 'y3');

    expect(to(/^Academic year/)).toHaveValue('');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
  });

  it('takes a new key for other choices after an answer that was lost', async () => {
    api.promoteClass.mockRejectedValue(refused(0, 'NETWORK_ERROR'));
    await promoteClass();
    await userEvent.selectOptions(to(/^Section/), 's6a');
    const attempt = async (times: number) => {
      await userEvent.click(submit());
      await press('Promote', question());
      await waitFor(() => expect(api.promoteClass).toHaveBeenCalledTimes(times));
      await waitFor(() => expect(submit()).not.toBeDisabled());
    };

    await attempt(1);
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: 'Keep roll numbers' }));
    await attempt(2);
    await attempt(3);

    const [first, second, third] = api.promoteClass.mock.calls.map((call) => call[1] as string);
    expect(second).not.toBe(first);
    expect(third).toBe(second);
  });

  it('repeats one attempt with its key, and takes a new one after a refusal', async () => {
    api.promoteClass
      .mockRejectedValueOnce(refused(0, 'NETWORK_ERROR'))
      .mockRejectedValueOnce(refused(409, 'ROLL_NUMBER_TAKEN'))
      .mockRejectedValueOnce(refused(413, 'BATCH_TOO_LARGE'));
    await promoteClass();
    await userEvent.selectOptions(to(/^Section/), 's6a');
    const attempt = async (times: number) => {
      await userEvent.click(submit());
      await press('Promote', question());
      await waitFor(() => expect(api.promoteClass).toHaveBeenCalledTimes(times));
      await waitFor(() => expect(submit()).not.toBeDisabled());
    };

    await attempt(1);
    await attempt(2);
    expect(await banner()).toHaveTextContent('ROLL_NUMBER_TAKEN');
    await attempt(3);

    const [first, second, third] = api.promoteClass.mock.calls.map((call) => call[1] as string);
    expect(second).toBe(first);
    expect(third).not.toBe(second);
  });
});

describe('the choices of a promotion', () => {
  it('offer only the years after the one the student is in', async () => {
    await promoteOne();

    const offered = [...to(/^Academic year/).options].map((option) => option.value).filter(Boolean);
    expect(offered).toEqual(['y2', 'y3']);
  });

  it('start from the first year listed when none is the current one', async () => {
    years.mockResolvedValue(YEARS.map((year) => ({ ...year, isCurrent: false })));
    await promoteClass();

    expect(from(/^Academic year/)).toHaveValue('y3');
  });

  it('are proposed afresh for another source, and the refusals of the old ones go', async () => {
    api.promoteClass.mockRejectedValue(refused(409, 'SOME_REFUSAL', 'toSectionId'));
    await promoteClass();
    await userEvent.selectOptions(to(/^Academic year/), 'y3');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());
    await press('Promote', question());
    await waitFor(() => expect(to(/^Section/)).toHaveAccessibleDescription('as the server says'));

    await userEvent.selectOptions(from(/^Class/), 'c6');

    expect(to(/^Academic year/)).toHaveValue('y2');
    expect(to(/^Section/)).not.toHaveAccessibleDescription();
  });

  it('leave no section of one class chosen for another, on either side', async () => {
    await promoteClass();
    await userEvent.selectOptions(from(/^Section/), 's5a');
    await userEvent.selectOptions(to(/^Section/), 's6a');

    await userEvent.selectOptions(from(/^Class/), 'c6');
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.selectOptions(to(/^Class/), 'c5');
    expect(submit()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.selectOptions(to(/^Section/), 's5b');
    await userEvent.click(submit());
    await press('Promote', question());

    expect(api.promoteClass.mock.lastCall![0]).toMatchObject({ fromSectionId: null, toSectionId: 's5b' });
  });

  it.each([
    [
      'toAcademicYearId',
      () => to(/^Academic year/),
      () => userEvent.selectOptions(to(/^Academic year/), 'y3'),
    ],
    ['toClassId', () => to(/^Class/), () => userEvent.selectOptions(to(/^Class/), 'c6')],
    ['toSectionId', () => to(/^Section/), () => userEvent.selectOptions(to(/^Section/), 's5b')],
    [
      'rollNumber',
      () => within(dialog()).getByLabelText('Roll number'),
      () => userEvent.type(within(dialog()).getByLabelText('Roll number'), '3'),
    ],
  ])('say a refusal of %s under it alone, until it is changed', async (name, control, change) => {
    api.promote.mockRejectedValue(refused(409, 'SOME_REFUSAL', name));
    await promoteOne();
    await userEvent.selectOptions(to(/^Class/), 'c5');
    await userEvent.selectOptions(to(/^Section/), 's5a');
    await userEvent.click(submit());

    await waitFor(() => expect(control()).toHaveAccessibleDescription(/as the server says/));
    expect(within(dialog()).queryByText(/SOME_REFUSAL/)).toBeNull();

    await change();

    expect(within(dialog()).queryByText('as the server says')).toBeNull();
  });

  it('send no new roll number for a student who completes the final class', async () => {
    await promoteOne();
    await userEvent.type(within(dialog()).getByLabelText('Roll number'), '3');
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: 'Completes the final class' }));
    await userEvent.click(submit());
    await press('Promote', question());

    expect(api.promote).toHaveBeenCalledExactlyOnceWith('st1', {
      toAcademicYearId: null,
      toClassId: null,
      toSectionId: null,
    });
  });
});

describe('what a promotion takes and tells', () => {
  it('goes nowhere while there is no year to take the students from', async () => {
    years.mockResolvedValue([]);
    await promoteClass();
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: /final class/ }));

    expect(submit()).toHaveAttribute('aria-disabled', 'true');
  });

  it('sends no roll number for a field that was emptied', async () => {
    await promoteOne();
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.clear(within(dialog()).getByLabelText('Roll number'));
    await userEvent.click(submit());

    expect(api.promote).toHaveBeenCalledExactlyOnceWith('st1', {
      toAcademicYearId: 'y2',
      toClassId: 'c6',
      toSectionId: 's6a',
    });
  });

  it('reads the classes again on another try', async () => {
    const listed = await classes();
    classes.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    show('one');
    await userEvent.click(await screen.findByRole('button', { name: 'Promote' }));
    const again = await within(dialog()).findByRole('button', { name: 'Try again' });
    classes.mockResolvedValue(listed);
    await userEvent.click(again);

    expect(await within(dialog()).findByRole('group', { name: 'Promote to' })).toBeInTheDocument();
  });

  it('offers the sections of each side’s own class alone', async () => {
    await promoteClass();
    const offered = (select: HTMLSelectElement) => [...select.options].map((option) => option.value);

    expect(offered(from(/^Section/))).toEqual(['', 's5a', 's5b']);
    expect(offered(to(/^Section/))).toEqual(['', 's6a']);
  });

  it('says how many of a class completed the final class', async () => {
    await promoteClass();
    await userEvent.click(within(dialog()).getByRole('checkbox', { name: /final class/ }));
    await userEvent.click(submit());
    await press('Promote', question());

    expect(await within(dialog()).findByText('30 students completed the final class')).toBeInTheDocument();
  });

  it('has the classes read again, which count who sits in them', async () => {
    const { queryClient } = await promoteOne();
    const counted = ['school', 'classes', 'another-list'];
    queryClient.setQueryData(counted, []);
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());

    await within(dialog()).findByText('Asha Rao promoted to Class 6 · A');
    await waitFor(() => expect(queryClient.getQueryState(counted)?.isInvalidated).toBe(true));
  });
});

describe('the promotion dialog', () => {
  it('stays with its years when they cannot be read again', async () => {
    const { reread } = await promoteOne();
    years.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

    await reread();

    expect(to(/^Academic year/)).toHaveValue('y2');
    expect(within(dialog()).queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('keeps the place the student was in when it was asked for', async () => {
    const { reread } = await promoteOne();
    api.get.mockResolvedValue(
      student({ placement: { ...PLACEMENT, classId: 'c6', sectionId: 's6a', rollNumber: '40' } }),
    );

    await reread();

    expect(dialog()).toHaveTextContent('Asha Rao · Class 5 · A · Roll 12');
  });

  it('of a class closes, and warns of a section over its capacity', async () => {
    api.promoteClass.mockResolvedValue({
      data: { promotedCount: 30, skipped: [] },
      warnings: ['SECTION_OVER_CAPACITY'],
    });
    await promoteClass();
    await press('Cancel', dialog());
    expect(screen.queryByRole('dialog')).toBeNull();

    await press('Promote a class');
    await within(dialog()).findByRole('group', { name: 'Promote to' });
    await userEvent.selectOptions(to(/^Section/), 's6a');
    await userEvent.click(submit());
    await press('Promote', question());

    expect(await within(dialog()).findByRole('listitem')).toHaveTextContent(
      'The section is now over its capacity.',
    );
  });
});

describe('the promotion calls', () => {
  it('are STU-09 for a student and PRM-01, with its key, for a class', async () => {
    const request = vi.fn().mockResolvedValue({ data: { promotedCount: 1, skipped: [] }, meta: null });
    const students = createStudentsApi({ request } as unknown as ApiClient);
    const target = { toAcademicYearId: 'y2', toClassId: 'c6', toSectionId: 's6a' };
    const group = {
      institutionId: 'i1',
      fromAcademicYearId: 'y1',
      fromClassId: 'c5',
      fromSectionId: null,
      keepRollNumbers: true,
      ...target,
    };

    await students.promote('st/1', target);
    expect(request.mock.lastCall).toEqual([
      'students/st%2F1/promote',
      { method: 'POST', body: target, idempotencyKey: undefined },
    ]);

    await students.promoteClass(group, 'k1');
    expect(request.mock.lastCall).toEqual([
      'promotions',
      { method: 'POST', body: group, idempotencyKey: 'k1' },
    ]);
  });
});
