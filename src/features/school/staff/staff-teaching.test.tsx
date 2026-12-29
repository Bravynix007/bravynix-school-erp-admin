import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import { member } from '@/test/staff';
import { inEnglish, WordsProvider } from '@/words/words';
import { StaffClassTeacher } from './staff-class-teacher';
import { createStaffApi } from './staff-api';
import { StaffTeaching } from './staff-teaching';
import type { TeachingAssignment } from './types';
import { useStaffMember } from './use-staff';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  setClassTeacher: vi.fn(),
  teaching: vi.fn(),
  assignTeaching: vi.fn(),
  endTeaching: vi.fn(),
}));
vi.mock('./staff-api', async (original) => ({ ...(await original<object>()), staffApi: api }));

const years = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));
const subjects = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../subjects/subjects-api', () => ({ subjectsApi: subjects }));

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

const assignment = (id: string, subject: string, section = 'A'): TeachingAssignment => ({
  id,
  academicYearId: 'y1',
  section: { id: 's1', className: 'Class 5', displayName: section },
  subject: { id: `id-${subject}`, name: subject },
});

/** The member as read, which is what the cards are given on the profile. */
function Card({ of: Of }: { of: typeof StaffTeaching }) {
  const query = useStaffMember('m1');
  return query.data ? <Of member={query.data} /> : null;
}

function show(card: typeof StaffTeaching) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <Card of={card} />
        </WordsProvider>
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

const field = (key: Parameters<typeof inEnglish>[0]) => screen.findByLabelText(inEnglish(key));
const choose = async (key: Parameters<typeof inEnglish>[0], value: string) =>
  userEvent.selectOptions(await field(key), value);
const button = (name: string) => screen.getByRole('button', { name });
const inert = (name: string) => expect(button(name)).toHaveAttribute('aria-disabled', 'true');
const retry = () => screen.findByRole('button', { name: inEnglish('retry') });
/** The keyboard is on the card that holds the form, not dropped to the page. */
const keptOnCard = () =>
  waitFor(() => {
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toContainElement(screen.getByRole('form'));
  });

beforeEach(() => {
  vi.resetAllMocks();
  api.get.mockResolvedValue(
    member({ subjectIds: ['su1', 'su2'], classTeachers: [{ academicYearId: 'y1', sectionId: 's1' }] }),
  );
  api.teaching.mockResolvedValue([]);
  years.list.mockResolvedValue([
    { id: 'y0', name: '2025-26', isCurrent: false },
    { id: 'y1', name: '2026-27', isCurrent: true },
  ]);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 2 }]);
  sections.list.mockResolvedValue([
    { id: 's1', displayName: 'A' },
    { id: 's2', displayName: 'B' },
  ]);
  subjects.list.mockResolvedValue([
    { id: 'su1', name: 'Mathematics' },
    { id: 'su2', name: 'Science' },
    { id: 'su3', name: 'Drawing' },
  ]);
});

describe('the class teacher', () => {
  const save = () => inEnglish('staffClassTeacherSave');
  const section = () => field('staffClassTeacherSection');

  it('shows the section they lead in the current year, with nothing to save', async () => {
    show(StaffClassTeacher);

    expect(await section()).toHaveValue('s1');
    expect(await field('staffClassTeacherYear')).toHaveValue('y1');
    expect(screen.getByRole('option', { name: 'Class 5 · B' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: inEnglish('masterEntryKept') })).not.toBeInTheDocument();
    inert(save());
    await userEvent.click(button(save()));
    expect(api.setClassTeacher).not.toHaveBeenCalled();
  });

  it('saves another section for the year, and shows it even if the record cannot be read again', async () => {
    api.setClassTeacher.mockResolvedValue({ academicYearId: 'y1', sectionId: 's2' });
    show(StaffClassTeacher);
    await section();
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

    await choose('staffClassTeacherSection', 's2');
    await userEvent.click(button(save()));

    await screen.findByText(inEnglish('staffClassTeacherSaved'));
    expect(api.setClassTeacher).toHaveBeenCalledWith('m1', { academicYearId: 'y1', sectionId: 's2' });
    expect(await section()).toHaveValue('s2');
    inert(save());
  });

  it('ends it with no section', async () => {
    api.setClassTeacher.mockResolvedValue(null);
    show(StaffClassTeacher);
    await section();
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

    await choose('staffClassTeacherSection', '');
    await userEvent.click(button(save()));

    await screen.findByText(inEnglish('staffClassTeacherSaved'));
    expect(api.setClassTeacher).toHaveBeenCalledWith('m1', { academicYearId: 'y1', sectionId: null });
    expect(await section()).toHaveValue('');
    inert(save());
  });

  it('shows what each year holds, and lets go of an unsaved choice', async () => {
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');

    await choose('staffClassTeacherYear', 'y0');
    expect(await section()).toHaveValue('');
    inert(save());
    await choose('staffClassTeacherYear', 'y1');
    expect(await section()).toHaveValue('s1');
    inert(save());
  });

  it('keeps a section that is no longer offered in the list', async () => {
    sections.list.mockResolvedValue([{ id: 's2', displayName: 'B' }]);
    show(StaffClassTeacher);

    expect(await section()).toHaveValue('s1');
    expect(screen.getByRole('option', { name: inEnglish('masterEntryKept') })).toBeInTheDocument();
    // Chosen over, it can still be chosen back.
    await choose('staffClassTeacherSection', 's2');
    await choose('staffClassTeacherSection', 's1');
    inert(save());
  });

  it.each([
    ['CLASS_TEACHER_TAKEN', 409, 'errorClassTeacherTaken'],
    ['NOT_FOUND', 404, 'errorClassTeacherNotFound'],
    ['STAFF_BLOCKED', 422, 'webStaffBlocked'],
    ['REFERENCE_INACTIVE', 422, 'errorReferenceInactive'],
  ] as const)('says why %s refused it, until another choice', async (code, status, word) => {
    api.setClassTeacher.mockRejectedValue(refused(status, code));
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');
    await userEvent.click(button(save()));

    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
    expect(await section()).toHaveValue('s2');
    await choose('staffClassTeacherSection', '');
    expect(screen.queryByText(inEnglish(word))).not.toBeInTheDocument();
  });

  it('reads the sections again when one is refused, so a gone one is shown as such', async () => {
    api.setClassTeacher.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');
    sections.list.mockResolvedValue([{ id: 's1', displayName: 'A' }]);

    await userEvent.click(button(save()));

    expect(await screen.findByRole('option', { name: inEnglish('masterEntryKept') })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Class 5 · B' })).not.toBeInTheDocument();
  });

  it('reads the years again when a save is refused', async () => {
    api.setClassTeacher.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');
    years.list.mockResolvedValue([{ id: 'y1', name: '2026-27', isCurrent: true }]);

    await userEvent.click(button(save()));

    await waitFor(() => expect(screen.queryByRole('option', { name: '2025-26' })).not.toBeInTheDocument());
  });

  it('is locked while it is sent', async () => {
    api.setClassTeacher.mockReturnValue(new Promise(() => {}));
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');

    await userEvent.click(button(save()));

    expect(await section()).toBeDisabled();
    expect(await field('staffClassTeacherYear')).toBeDisabled();
    expect(button(save())).toHaveAttribute('aria-busy', 'true');
  });

  it('says when there is no academic year', async () => {
    years.list.mockResolvedValue([]);
    show(StaffClassTeacher);

    expect(await screen.findByText(inEnglish('staffClassTeacherNoYears'))).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it.each([
    ['the years', years.list],
    ['the classes', classes.list],
    ['the sections', sections.list],
  ])('reads %s again after a failure, and keeps the keyboard on the card', async (_what, read) => {
    read.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show(StaffClassTeacher);

    await userEvent.click(await retry());

    expect(await section()).toHaveValue('s1');
    await keptOnCard();
  });

  it('keeps the year of a section chosen and not saved, when another year is made current', async () => {
    const { reread } = show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');
    years.list.mockResolvedValue([
      { id: 'y0', name: '2025-26', isCurrent: true },
      { id: 'y1', name: '2026-27', isCurrent: false },
    ]);

    await reread();

    expect(await field('staffClassTeacherYear')).toHaveValue('y1');
    expect(await section()).toHaveValue('s2');
  });

  it('starts from the first year listed when none is the current one', async () => {
    years.list.mockResolvedValue([
      { id: 'y0', name: '2025-26', isCurrent: false },
      { id: 'y1', name: '2026-27', isCurrent: false },
    ]);
    show(StaffClassTeacher);

    expect(await field('staffClassTeacherYear')).toHaveValue('y0');
  });

  it('lets go of a refusal when another year is chosen', async () => {
    api.setClassTeacher.mockRejectedValue(refused(409, 'CLASS_TEACHER_TAKEN'));
    show(StaffClassTeacher);
    await section();
    await choose('staffClassTeacherSection', 's2');
    await userEvent.click(button(save()));
    await screen.findByText(inEnglish('errorClassTeacherTaken'));

    await choose('staffClassTeacherYear', 'y0');

    expect(screen.queryByText(inEnglish('errorClassTeacherTaken'))).not.toBeInTheDocument();
  });

  it('keeps what the other years hold when one is saved', async () => {
    api.get.mockResolvedValue(
      member({
        classTeachers: [
          { academicYearId: 'y0', sectionId: 's2' },
          { academicYearId: 'y1', sectionId: 's1' },
        ],
      }),
    );
    api.setClassTeacher.mockResolvedValue({ academicYearId: 'y1', sectionId: 's2' });
    show(StaffClassTeacher);
    await section();
    api.get.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await choose('staffClassTeacherSection', 's2');
    await userEvent.click(button(save()));
    await screen.findByText(inEnglish('staffClassTeacherSaved'));

    await choose('staffClassTeacherYear', 'y0');

    expect(await section()).toHaveValue('s2');
  });

  it('leaves the keyboard where it is on a first read', async () => {
    show(StaffClassTeacher);
    await section();
    await new Promise((resolve) => setTimeout(resolve));

    expect(document.body).toHaveFocus();
  });
});

describe('the teaching', () => {
  const assign = () => inEnglish('staffTeachingAssign');
  const end = 'End Mathematics, Class 5 · A';
  const options = async (key: Parameters<typeof inEnglish>[0]) =>
    within(await field(key))
      .getAllByRole('option')
      .map((option) => option.textContent);

  it('lists what they teach in the current year, and offers their own subjects', async () => {
    api.teaching.mockResolvedValue([assignment('t1', 'Mathematics'), assignment('t2', 'Science', 'B')]);
    show(StaffTeaching);

    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      `MathematicsClass 5 · A${inEnglish('staffTeachingEnd')}`,
      `ScienceClass 5 · B${inEnglish('staffTeachingEnd')}`,
    ]);
    expect(api.teaching).toHaveBeenCalledWith({
      institutionId: 'i1',
      academicYearId: 'y1',
      staffMemberId: 'm1',
    });
    expect(await options('staffTeachingSubject')).toEqual([
      inEnglish('staffTeachingChoose'),
      'Mathematics',
      'Science',
    ]);
    expect(await options('staffTeachingSection')).toEqual([
      inEnglish('staffTeachingChoose'),
      'Class 5 · A',
      'Class 5 · B',
    ]);
  });

  it('reads the year that is chosen', async () => {
    api.teaching.mockImplementation(async ({ academicYearId }: { academicYearId: string }) =>
      academicYearId === 'y0' ? [assignment('t9', 'Drawing')] : [],
    );
    show(StaffTeaching);
    expect(await screen.findByText(inEnglish('staffTeachingNone'))).toBeInTheDocument();

    await choose('staffTeachingYear', 'y0');

    expect(await screen.findByRole('heading', { name: 'Drawing' })).toBeInTheDocument();
    expect(screen.queryByText(inEnglish('staffTeachingNone'))).not.toBeInTheDocument();
  });

  it('assigns a subject in a section once both are chosen, then clears the choice', async () => {
    api.assignTeaching.mockResolvedValue(assignment('t3', 'Science', 'B'));
    show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    inert(assign());
    await choose('staffTeachingSection', 's2');
    inert(assign());
    await userEvent.click(button(assign()));
    expect(api.assignTeaching).not.toHaveBeenCalled();
    await choose('staffTeachingSubject', 'su2');
    api.teaching.mockResolvedValue([assignment('t3', 'Science', 'B')]);

    await userEvent.click(button(assign()));

    await screen.findByText('Science in Class 5 · B assigned');
    expect(api.assignTeaching).toHaveBeenCalledWith({
      staffMemberId: 'm1',
      academicYearId: 'y1',
      sectionId: 's2',
      subjectId: 'su2',
    });
    expect(await screen.findByRole('heading', { name: 'Science' })).toBeInTheDocument();
    expect(await field('staffTeachingSection')).toHaveValue('');
    expect(await field('staffTeachingSubject')).toHaveValue('');
  });

  it.each([
    ['DUPLICATE', 409, 'errorTeachingDuplicate'],
    ['SUBJECT_NOT_TAUGHT', 422, 'errorSubjectNotTaught'],
    ['STAFF_BLOCKED', 422, 'webStaffBlocked'],
  ] as const)('says why %s refused an assignment, until another choice', async (code, status, word) => {
    api.assignTeaching.mockRejectedValue(refused(status, code));
    show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    await choose('staffTeachingSection', 's1');
    await choose('staffTeachingSubject', 'su1');
    await userEvent.click(button(assign()));

    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
    expect(await field('staffTeachingSubject')).toHaveValue('su1');
    await choose('staffTeachingSubject', 'su2');
    expect(screen.queryByText(inEnglish(word))).not.toBeInTheDocument();
  });

  it.each([
    [
      'a subject',
      'staffTeachingSubject',
      () => subjects.list.mockResolvedValue([{ id: 'su2', name: 'Science' }]),
    ],
    [
      'a section',
      'staffTeachingSection',
      () => sections.list.mockResolvedValue([{ id: 's2', displayName: 'B' }]),
    ],
  ] as const)('lets go of %s that a refusal shows to be gone', async (_what, gone, remove) => {
    api.assignTeaching.mockRejectedValue(refused(422, 'REFERENCE_INACTIVE'));
    show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    await choose('staffTeachingSection', 's1');
    await choose('staffTeachingSubject', 'su1');
    remove();

    await userEvent.click(button(assign()));

    await waitFor(async () => expect(await field(gone)).toHaveValue(''));
    expect(screen.getByText(inEnglish('errorReferenceInactive'))).toBeInTheDocument();
    inert(assign());
  });

  it('is locked while an assignment is sent', async () => {
    api.assignTeaching.mockReturnValue(new Promise(() => {}));
    show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    await choose('staffTeachingSection', 's1');
    await choose('staffTeachingSubject', 'su1');

    await userEvent.click(button(assign()));
    await userEvent.click(button(assign()));

    expect(api.assignTeaching).toHaveBeenCalledTimes(1);
    expect(await field('staffTeachingSection')).toBeDisabled();
    expect(await field('staffTeachingSubject')).toBeDisabled();
    expect(await field('staffTeachingYear')).toBeDisabled();
  });

  it('ends an assignment after asking, and keeps the keyboard on the card', async () => {
    api.teaching.mockResolvedValue([assignment('t1', 'Mathematics')]);
    api.endTeaching.mockResolvedValue(null);
    show(StaffTeaching);
    await userEvent.click(await screen.findByRole('button', { name: end }));
    const dialog = screen.getByRole('dialog', { name: 'End Mathematics in Class 5 · A?' });
    expect(within(dialog).getByText(inEnglish('staffTeachingEndMessage'))).toBeInTheDocument();
    expect(api.endTeaching).not.toHaveBeenCalled();
    api.teaching.mockResolvedValue([]);

    await userEvent.click(within(dialog).getByRole('button', { name: inEnglish('staffTeachingEndAction') }));

    await screen.findByText('Mathematics in Class 5 · A ended');
    expect(api.endTeaching).toHaveBeenCalledWith('t1');
    await screen.findByText(inEnglish('staffTeachingNone'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await keptOnCard();
  });

  it('says that an assignment is already gone, and takes it off the list', async () => {
    const other = assignment('t2', 'Science', 'B');
    api.teaching.mockResolvedValue([assignment('t1', 'Mathematics'), other]);
    api.endTeaching.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show(StaffTeaching);
    await userEvent.click(await screen.findByRole('button', { name: end }));
    api.teaching.mockResolvedValue([other]);
    await userEvent.click(button(inEnglish('staffTeachingEndAction')));

    expect(await screen.findByText(inEnglish('errorTeachingNotFound'))).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('listitem', { hidden: true })).toHaveLength(1));
    await userEvent.click(button(inEnglish('cancel')));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await keptOnCard();

    // The refusal is not carried into the next question.
    await userEvent.click(button('End Science, Class 5 · B'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(inEnglish('errorTeachingNotFound'))).not.toBeInTheDocument();
  });

  it('says when they have no subject to give', async () => {
    api.get.mockResolvedValue(member({ subjectIds: [] }));
    show(StaffTeaching);

    expect(await screen.findByText(inEnglish('staffTeachingNoSubjects'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: assign() })).not.toBeInTheDocument();
  });

  it('says when there is no section to put them in', async () => {
    classes.list.mockResolvedValue([]);
    show(StaffTeaching);

    expect(await screen.findByText(inEnglish('staffTeachingNoSections'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: assign() })).not.toBeInTheDocument();
  });

  it('says when there is no academic year, without reading assignments', async () => {
    years.list.mockResolvedValue([]);
    show(StaffTeaching);

    expect(await screen.findByText(inEnglish('staffTeachingNoYears'))).toBeInTheDocument();
    expect(api.teaching).not.toHaveBeenCalled();
  });

  it('reads the subjects again after a failure', async () => {
    subjects.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show(StaffTeaching);

    await userEvent.click(await retry());

    expect(await field('staffTeachingSubject')).toBeInTheDocument();
  });

  it('reads the assignments again after a failure, and keeps the keyboard on the card', async () => {
    api.teaching.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show(StaffTeaching);

    await userEvent.click(await retry());

    expect(await screen.findByText(inEnglish('staffTeachingNone'))).toBeInTheDocument();
    await keptOnCard();
  });
});

describe('what the teaching keeps and says', () => {
  const assign = () => inEnglish('staffTeachingAssign');
  const stale = () => screen.findByText(inEnglish('homeRefreshFailed'));
  const chooseBoth = async () => {
    await choose('staffTeachingSection', 's2');
    await choose('staffTeachingSubject', 'su2');
  };

  it('keeps the year of what is chosen and not assigned, when another year is made current', async () => {
    const { reread } = show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    await chooseBoth();
    years.list.mockResolvedValue([
      { id: 'y0', name: '2025-26', isCurrent: true },
      { id: 'y1', name: '2026-27', isCurrent: false },
    ]);

    await reread();

    expect(await field('staffTeachingYear')).toHaveValue('y1');
    expect(await field('staffTeachingSection')).toHaveValue('s2');
    expect(await field('staffTeachingSubject')).toHaveValue('su2');
  });

  it.each([
    ['the assignments', api.teaching],
    ['the subjects', subjects.list],
    ['the years', years.list],
  ])('says when %s could not be read again, and keeps what it has', async (_what, read) => {
    const { reread } = show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));
    read.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));

    await reread();

    expect(await stale()).toBeInTheDocument();
    expect(screen.getByText(inEnglish('staffTeachingNone'))).toBeInTheDocument();
  });

  it('reads the classes again on another try', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show(StaffTeaching);

    await userEvent.click(await retry());

    expect(await field('staffTeachingSection')).toBeInTheDocument();
  });

  it('waits for the list before anything can be assigned', async () => {
    api.teaching.mockReturnValue(new Promise(() => {}));
    show(StaffTeaching);
    await field('staffTeachingSection');

    await chooseBoth();

    inert(assign());
  });

  it('says in its own words why the list could not be read', async () => {
    api.teaching.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show(StaffTeaching);

    expect(await screen.findByText(inEnglish('errorTeachingNotFound'))).toBeInTheDocument();
  });

  it('is busy while an assignment is ended', async () => {
    api.teaching.mockResolvedValue([assignment('t1', 'Mathematics')]);
    api.endTeaching.mockReturnValue(new Promise(() => {}));
    show(StaffTeaching);
    await userEvent.click(await screen.findByRole('button', { name: 'End Mathematics, Class 5 · A' }));

    await userEvent.click(button(inEnglish('staffTeachingEndAction')));

    expect(button(inEnglish('staffTeachingEndAction'))).toHaveAttribute('aria-busy', 'true');
  });

  it('holds each member’s list as their own', async () => {
    const { queryClient } = show(StaffTeaching);
    await screen.findByText(inEnglish('staffTeachingNone'));

    const held = queryClient
      .getQueryCache()
      .findAll()
      .map((query) => query.queryKey);
    expect(held).toContainEqual(['school', 'staff', 'teaching', 'm1', 'y1']);
  });
});

describe('the calls of a class teacher and an assignment', () => {
  const client = () => ({ data: vi.fn(), request: vi.fn() });
  const staffApiOf = (fake: ReturnType<typeof client>) => createStaffApi(fake as unknown as ApiClient);
  const query = { institutionId: 'i1', academicYearId: 'y1', staffMemberId: 'm1' };

  it('read every page of the assignments', async () => {
    const fake = client();
    fake.request.mockImplementation(async (_path: string, { query }: { query: { page: number } }) => ({
      data: [assignment(`t${query.page}`, 'Mathematics')],
      meta: { page: query.page, limit: 100, totalItems: 3, totalPages: 3 },
    }));

    const all = await staffApiOf(fake).teaching(query);

    expect(all.map((one) => one.id)).toEqual(['t1', 't2', 't3']);
    expect(fake.request.mock.calls).toEqual(
      [1, 2, 3].map((page) => ['teaching-assignments', { query: { ...query, page, limit: 100 } }]),
    );
  });

  it('set, assign and end', async () => {
    const fake = client();
    const made = { staffMemberId: 'm1', academicYearId: 'y1', sectionId: 's1', subjectId: 'su1' };

    await staffApiOf(fake).setClassTeacher('m 1', { academicYearId: 'y1', sectionId: null });
    await staffApiOf(fake).assignTeaching(made);
    await staffApiOf(fake).endTeaching('t 1');

    expect(fake.data.mock.calls).toEqual([
      ['staff/m%201/class-teacher', { method: 'PUT', body: { academicYearId: 'y1', sectionId: null } }],
      ['teaching-assignments', { method: 'POST', body: made }],
      ['teaching-assignments/t%201', { method: 'DELETE' }],
    ]);
  });
});
