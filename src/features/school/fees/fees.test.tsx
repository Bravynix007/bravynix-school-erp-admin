import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { formatMoney } from '@/lib/format/money';
import { inEnglish, WordsProvider } from '@/words/words';
import { currentYearKey, yearsKey } from '../academic-years/use-academic-years';
import { createFeesApi } from './fees-api';
import { FeesScreen } from './fees-screen';
import { feesKey } from './use-fees';
import type { FeeStructure, FeeStudent, FeeSummary } from './types';

const api = vi.hoisted(() => ({
  applying: vi.fn(),
  structure: vi.fn(),
  add: vi.fn(),
  change: vi.fn(),
  deactivate: vi.fn(),
  summary: vi.fn(),
}));
vi.mock('./fees-api', async (original) => ({ ...(await original<object>()), feesApi: api }));

const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));
const years = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../academic-years/academic-years-api', () => ({ academicYearsApi: years }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const structure = (overrides: Partial<FeeStructure> = {}): FeeStructure => ({
  id: 'fs1',
  institutionId: 'i1',
  academicYearId: 'y1',
  classId: 'c5',
  sectionId: null,
  applyTo: 1,
  totalAmount: '42000.00',
  categories: [
    { id: 'cat1', categoryName: 'Tuition', amount: '40000.00', discountAmount: '0.00', displayOrder: 1 },
    { id: 'cat2', categoryName: 'Books', amount: '2500.00', discountAmount: '500.00', displayOrder: 2 },
  ],
  instalments: [
    { instalmentNo: 1, dueDate: '2026-07-01' },
    { instalmentNo: 2, dueDate: '2026-11-01' },
  ],
  version: 3,
  ...overrides,
});

const summary: FeeSummary = {
  studentCount: 2,
  totalFeesAmount: '84000.00',
  paidAmount: '21000.00',
  pendingAmount: '63000.00',
  owingStudentCount: 2,
};

const student = (overrides: Partial<FeeStudent> = {}): FeeStudent & { id: string } => ({
  id: 'st1',
  studentId: 'st1',
  firstName: 'Asha',
  lastName: 'Rao',
  photoFileId: null,
  admissionNo: 'A-101',
  rollNumber: '7',
  sectionName: 'A',
  account: { paidAmount: '21000.00', balanceAmount: '21000.00', paymentStatus: 2 },
  ...overrides,
});

const page = (items: (FeeStudent & { id: string })[], of: FeeSummary = summary) => ({
  summary: of,
  students: { items, meta: { page: 1, limit: 20, totalItems: items.length } },
});

const refused = (status: number, code: string, details: Record<string, unknown> = {}) =>
  new ApiError(status, code, 'refused', 'req-1', [], details);

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  institutions.list.mockResolvedValue([{ id: 'i1', name: 'Sri Vidya High School' }]);
  years.list.mockResolvedValue([
    { id: 'y1', name: '2026-2027', startDate: '2026-06-01', endDate: '2027-03-31', isCurrent: true },
  ]);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
  sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);
  api.applying.mockResolvedValue(structure());
  api.summary.mockResolvedValue(page([student()]));
});

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });

function show(address = 'class=c5', client = newClient()) {
  window.history.replaceState(null, '', `/school/fees?${address}`);
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <FeesScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const card = async () =>
  within(
    (await screen.findByRole('heading', { level: 2, name: inEnglish('feesBreakdownTitle') })).parentElement!,
  );
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('Manage Fees', () => {
  it('asks for a class before it reads anything of fees', async () => {
    show('');
    expect(await screen.findByText(inEnglish('feesChooseClassTitle'))).toBeInTheDocument();
    expect(api.applying).not.toHaveBeenCalled();
    expect(api.summary).not.toHaveBeenCalled();
  });

  it('shows what is collected, the breakdown and each student', async () => {
    show();
    const breakdown = await card();
    expect(breakdown.getByText(inEnglish('feesAppliesToClass'))).toBeInTheDocument();
    expect(breakdown.getByText('Tuition')).toBeInTheDocument();
    expect(
      breakdown.getByText(inEnglish('feesCategoryDiscount', { amount: formatMoney('500.00') })),
    ).toBeInTheDocument();
    expect(breakdown.getByText(inEnglish('feesInstalmentNumber', { number: 2 }))).toBeInTheDocument();
    expect(breakdown.getByText('01-11-2026')).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesOwing', { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesStudentCount', { count: 2 }))).toBeInTheDocument();
    expect(
      screen.getByText(inEnglish('feesStudentPending', { amount: formatMoney('21000.00') })),
    ).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesStatusPartiallyPaid'))).toBeInTheDocument();
    expect(api.summary).toHaveBeenCalledWith(
      expect.objectContaining({ institutionId: 'i1', classId: 'c5', page: 1 }),
    );
  });

  it('says a student no structure bills has none', async () => {
    api.applying.mockResolvedValue(null);
    api.summary.mockResolvedValue(page([student({ account: null })]));
    show();
    expect(await screen.findByText(inEnglish('feesNoStructureTitle'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesStudentNoStructure'))).toBeInTheDocument();
  });

  it('narrows the list to one payment status, and says when nobody has it', async () => {
    show();
    await card();
    api.summary.mockResolvedValue(page([]));
    await userEvent.click(screen.getByRole('tab', { name: inEnglish('feesStatusFilterPaid') }));
    expect(await screen.findByText(inEnglish('feesStatusFilterNoneTitle'))).toBeInTheDocument();
    expect(api.summary).toHaveBeenLastCalledWith(expect.objectContaining({ paymentStatus: 3, page: 1 }));
  });

  it('opens a student’s profile from the list', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Asha Rao/ }));
    expect(router.push).toHaveBeenCalledWith(expect.stringContaining('id=st1'));
  });

  it('offers a form for new fees that starts on what is chosen, and one to edit these', async () => {
    show();
    const breakdown = await card();
    expect(screen.getByRole('link', { name: inEnglish('feesAdd') })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/school\/fees\/new\/?\?class=c5&institution=i1$/),
    );
    expect(breakdown.getByRole('link', { name: inEnglish('feesEdit') })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/school\/fees\/edit\/?\?class=c5&id=fs1&institution=i1$/),
    );
  });

  it('deletes a structure once confirmed, and reads the fees again', async () => {
    api.deactivate.mockResolvedValue(null);
    show();
    await card();
    await press(inEnglish('feesDelete'));
    const dialog = within(screen.getByRole('dialog', { name: inEnglish('feesDeleteTitle') }));
    expect(api.deactivate).not.toHaveBeenCalled();
    api.applying.mockResolvedValue(null);
    await userEvent.click(dialog.getByRole('button', { name: inEnglish('feesDeleteConfirm') }));
    expect(await screen.findByText(inEnglish('feesNoStructureTitle'))).toBeInTheDocument();
    expect(api.deactivate).toHaveBeenCalledWith('fs1');
    expect(screen.getByText(inEnglish('feesDeleted'))).toBeInTheDocument();
  });

  it('sends one delete for a double press', async () => {
    api.deactivate.mockReturnValue(new Promise(() => {}));
    show();
    await card();
    await press(inEnglish('feesDelete'));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: inEnglish('feesDeleteConfirm'),
    });
    act(() => {
      confirm.click();
      confirm.click();
    });
    await waitFor(() => expect(api.deactivate).toHaveBeenCalled());
    expect(api.deactivate).toHaveBeenCalledTimes(1);
  });

  it('says why a structure that has payments is not deleted', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'FEE_STRUCTURE_IN_USE'));
    show();
    await card();
    await press(inEnglish('feesDelete'));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: inEnglish('feesDeleteConfirm') }));
    expect(await dialog.findByText(inEnglish('errorFeeStructureInUse'))).toBeInTheDocument();
  });

  it('says a read that failed, and reads again when asked', async () => {
    api.summary.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await card()).toBeTruthy();
  });
});

const filter = (word: 'feesFilterYear' | 'feesFilterClass' | 'feesFilterSection') =>
  screen.getByRole('combobox', { name: inEnglish(word) });
const tabOf = (word: 'feesStatusFilterAll' | 'feesStatusFilterDue') =>
  screen.getByRole('tab', { name: inEnglish(word) });
/** Enough students for three pages. */
const many = () => ({
  summary,
  students: { items: [student()], meta: { page: 1, limit: 20, totalItems: 45 } },
});
const twoClasses = () => {
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 1 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
  ]);
  sections.list.mockImplementation((classId: string) =>
    Promise.resolve([{ id: `s${classId}`, displayName: classId === 'c5' ? 'A' : 'B' }]),
  );
};
const offeredSections = () =>
  within(filter('feesFilterSection'))
    .getAllByRole('option')
    .map((option) => option.textContent);
const addressed = () => new URLSearchParams(window.location.search);

describe('the filters of Manage Fees', () => {
  beforeEach(twoClasses);

  it('offers the sections of the class chosen, and chooses the class of a section picked', async () => {
    show('');
    await waitFor(() => expect(filter('feesFilterSection')).toHaveTextContent('Class 6 · B'));
    await userEvent.selectOptions(filter('feesFilterSection'), 'sc6');
    expect(filter('feesFilterClass')).toHaveValue('c6');
    expect(offeredSections().join()).not.toContain('Class 5 · A');
    await waitFor(() =>
      expect(api.applying).toHaveBeenLastCalledWith(
        expect.objectContaining({ classId: 'c6', sectionId: 'sc6' }),
      ),
    );
    // A section of the class left behind does not come along.
    await userEvent.selectOptions(filter('feesFilterClass'), 'c5');
    expect(filter('feesFilterSection')).toHaveValue('');
    await waitFor(() =>
      expect(api.applying).toHaveBeenLastCalledWith(
        expect.objectContaining({ classId: 'c5', sectionId: '' }),
      ),
    );
  });

  it('keeps the section when its own class is chosen again', async () => {
    show('class=c5&section=sc5');
    await card();
    await userEvent.selectOptions(filter('feesFilterClass'), 'c5');
    expect(filter('feesFilterSection')).toHaveValue('sc5');
  });

  it('starts another class at its first page and at everyone', async () => {
    api.summary.mockResolvedValue(many());
    show('class=c5&status=due&page=2');
    await card();
    expect(tabOf('feesStatusFilterDue')).toHaveAttribute('aria-selected', 'true');
    await userEvent.selectOptions(filter('feesFilterClass'), 'c6');
    await waitFor(() =>
      expect(api.summary).toHaveBeenLastCalledWith(expect.objectContaining({ classId: 'c6', page: 1 })),
    );
    expect(api.summary.mock.calls.at(-1)![0].paymentStatus).toBeUndefined();
    await waitFor(() => expect(tabOf('feesStatusFilterAll')).toHaveAttribute('aria-selected', 'true'));
    expect(addressed().get('status')).toBeNull();
    expect(addressed().get('page')).toBeNull();
  });

  it('keeps the status and the page in the address, to come back to', async () => {
    api.summary.mockResolvedValue(many());
    const client = newClient();
    const first = show('class=c5', client);
    await card();
    await userEvent.click(tabOf('feesStatusFilterDue'));
    await press(inEnglish('webNextPage'));
    await waitFor(() => expect(addressed().get('page')).toBe('2'));
    expect(addressed().get('status')).toBe('due');
    const address = addressed().toString();
    first.unmount();
    api.summary.mockClear();
    show(address, client);
    await card();
    expect(tabOf('feesStatusFilterDue')).toHaveAttribute('aria-selected', 'true');
    expect(api.summary).toHaveBeenCalledWith(expect.objectContaining({ page: 2, paymentStatus: 1 }));
  });

  it('shows each class its own fees, never the one left behind', async () => {
    const tuitionOf = (classId: string) =>
      structure({
        id: `fs-${classId}`,
        classId,
        categories: [
          {
            id: 'cat1',
            categoryName: `Tuition of ${classId}`,
            amount: '1.00',
            discountAmount: '0.00',
            displayOrder: 1,
          },
        ],
      });
    let answer = () => {};
    api.applying.mockImplementation((scope: { classId: string }) =>
      scope.classId === 'c5'
        ? Promise.resolve(tuitionOf('c5'))
        : new Promise((resolve) => {
            answer = () => resolve(tuitionOf('c6'));
          }),
    );
    show('class=c5');
    await screen.findByText('Tuition of c5');
    await userEvent.selectOptions(filter('feesFilterClass'), 'c6');
    // Its students have been read, its structure not yet.
    await waitFor(() =>
      expect(api.summary).toHaveBeenLastCalledWith(expect.objectContaining({ classId: 'c6' })),
    );
    await act(async () => {});
    expect(screen.queryByText('Tuition of c5')).not.toBeInTheDocument();
    act(() => answer());
    expect(await screen.findByText('Tuition of c6')).toBeInTheDocument();
  });

  it('drops a delete being asked about when the year it was asked in is taken away', async () => {
    const current = {
      id: 'y1',
      name: '2026-2027',
      startDate: '2026-06-01',
      endDate: '2027-03-31',
      isCurrent: true,
    };
    years.list.mockResolvedValue([
      current,
      { id: 'y2', name: '2027-2028', startDate: '2027-06-01', endDate: '2028-03-31', isCurrent: false },
    ]);
    const client = newClient();
    show('class=c5&year=y2', client);
    await card();
    await press(inEnglish('feesDelete'));
    years.list.mockResolvedValue([current]);
    await act(() => client.invalidateQueries({ queryKey: yearsKey('i1') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('goes back to the first page when the status changes', async () => {
    api.summary.mockResolvedValue(many());
    show('class=c5&page=2');
    await card();
    await userEvent.click(tabOf('feesStatusFilterDue'));
    await waitFor(() =>
      expect(api.summary).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, paymentStatus: 1 })),
    );
  });
});

const confirmDelete = () =>
  userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: inEnglish('feesDeleteConfirm') }),
  );

describe('a delete refused because a choice is gone', () => {
  const thisYear = {
    id: 'y1',
    name: '2026-2027',
    startDate: '2026-06-01',
    endDate: '2027-03-31',
    isCurrent: true,
  };
  const closing = {
    id: 'y2',
    name: '2027-2028',
    startDate: '2027-06-01',
    endDate: '2028-03-31',
    isCurrent: false,
  };

  it.each([
    [422, 'REFERENCE_INACTIVE', 'errorReferenceInactive'],
    [404, 'NOT_FOUND', 'errorFeeNotFound'],
  ] as const)(
    'keeps the question and says why (%i), and reads the choices once it is closed',
    async (status, code, word) => {
      years.list.mockResolvedValue([thisYear, closing]);
      api.deactivate.mockRejectedValue(refused(status, code));
      show('class=c5&year=y2');
      await card();
      await press(inEnglish('feesDelete'));
      years.list.mockResolvedValue([thisYear]);
      await confirmDelete();
      const dialog = within(screen.getByRole('dialog'));
      expect(await dialog.findByText(inEnglish(word))).toBeInTheDocument();
      expect(years.list).toHaveBeenCalledTimes(1);
      await userEvent.click(dialog.getByRole('button', { name: inEnglish('cancel') }));
      // The year that is gone leaves the filters, for the current one.
      await waitFor(() => expect(filter('feesFilterYear')).toHaveValue(''));
      await card();
      await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    },
  );

  it('reads no choices again after any other refusal', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'FEE_STRUCTURE_IN_USE'));
    show();
    await card();
    await press(inEnglish('feesDelete'));
    await confirmDelete();
    await within(screen.getByRole('dialog')).findByText(inEnglish('errorFeeStructureInUse'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: inEnglish('cancel') }),
    );
    expect(years.list).toHaveBeenCalledTimes(1);
    expect(classes.list).toHaveBeenCalledTimes(1);
  });

  it('deletes the structure it asked about, whatever has been read since', async () => {
    const client = newClient();
    show('class=c5', client);
    await card();
    await press(inEnglish('feesDelete'));
    api.applying.mockResolvedValue(structure({ id: 'fs-other' }));
    await act(() => client.invalidateQueries({ queryKey: feesKey('i1') }));
    await confirmDelete();
    await waitFor(() => expect(api.deactivate).toHaveBeenCalled());
    expect(api.deactivate).toHaveBeenCalledWith('fs1');
  });

  it('keeps the keyboard on the page once a structure is deleted', async () => {
    show();
    await card();
    await press(inEnglish('feesDelete'));
    api.applying.mockResolvedValue(null);
    await confirmDelete();
    expect(await screen.findByText(inEnglish('feesNoStructureTitle'))).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says what was paid on a row that is fully paid', async () => {
    api.summary.mockResolvedValue({
      summary,
      students: {
        items: [
          student({
            account: {
              paidAmount: '40000.00',
              balanceAmount: '0.00',
              paymentStatus: 3,
            },
          }),
        ],
        meta: { page: 1, limit: 20, totalItems: 1 },
      },
    });
    show();
    expect(
      await screen.findByText(inEnglish('feesStudentPaid', { amount: formatMoney('40000.00') })),
    ).toBeInTheDocument();
  });
});

describe('the reads of Manage Fees', () => {
  it('says the share collected and what was paid', async () => {
    show();
    await card();
    expect(screen.getByText(inEnglish('feeTotalsPercent', { percent: 25 }))).toBeInTheDocument();
    expect(screen.getByText(formatMoney('21000.00'))).toBeInTheDocument();
    expect(screen.getByText(formatMoney('63000.00'))).toBeInTheDocument();
  });

  it('shows everyone for a status in the address that is none of them', async () => {
    show('class=c5&status=nonsense');
    await card();
    expect(tabOf('feesStatusFilterAll')).toHaveAttribute('aria-selected', 'true');
    // And lists them: an unknown status would leave no panel to hold the list.
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(api.summary).not.toHaveBeenCalledWith(
      expect.objectContaining({ paymentStatus: expect.anything() }),
    );
  });

  it.each([
    ['section', 'class=c5', 'feesFilterSection', 's5a'],
    ['year', 'class=c5', 'feesFilterYear', 'y0'],
  ] as const)('never shows one %s the structure of another', async (_, address, box, value) => {
    years.list.mockResolvedValue([
      { id: 'y1', name: '2026-2027', startDate: '2026-06-01', endDate: '2027-03-31', isCurrent: true },
      { id: 'y0', name: '2025-2026', startDate: '2025-06-01', endDate: '2026-03-31', isCurrent: false },
    ]);
    show(address);
    await screen.findByText('Tuition');
    await waitFor(() => expect(filter(box).querySelector(`option[value="${value}"]`)).not.toBeNull());
    api.applying.mockReturnValue(new Promise(() => {}));
    await userEvent.selectOptions(filter(box), value);
    await act(async () => {});
    expect(screen.queryByText('Tuition')).not.toBeInTheDocument();
  });

  it('reads the fees again on every visit', async () => {
    const client = newClient();
    const first = show('class=c5', client);
    await card();
    first.unmount();
    show('class=c5', client);
    await card();
    await waitFor(() => expect(api.applying).toHaveBeenCalledTimes(2));
    expect(api.summary).toHaveBeenCalledTimes(2);
  });

  it('keeps everything of fees under the current year, which a change of years throws away', () => {
    expect(feesKey('i1').slice(0, currentYearKey('i1').length)).toEqual(currentYearKey('i1'));
  });

  it('reads again after a delete that was refused, and says over what is kept when that fails', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'FEE_STRUCTURE_IN_USE'));
    show();
    await card();
    api.summary.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await press(inEnglish('feesDelete'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: inEnglish('feesDeleteConfirm') }),
    );
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(api.applying).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Tuition')).toBeInTheDocument();
  });

  it('says that the structure could not be read again, over what is kept', async () => {
    api.deactivate.mockRejectedValue(refused(409, 'FEE_STRUCTURE_IN_USE'));
    show();
    await card();
    api.applying.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    await press(inEnglish('feesDelete'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: inEnglish('feesDeleteConfirm') }),
    );
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(screen.getByText('Tuition')).toBeInTheDocument();
  });

  it('keeps the keyboard on the page when the classes are read on Try again', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('');
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(screen.queryByRole('button', { name: inEnglish('retry') })).not.toBeInTheDocument();
  });

  it('keeps the keyboard with the students when a status that failed is read on Try again', async () => {
    show();
    await card();
    api.summary.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await userEvent.click(tabOf('feesStatusFilterDue'));
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await waitFor(() => expect(screen.getByRole('table')).toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe('the fees requests', () => {
  const client = () => {
    const data = vi.fn().mockResolvedValue(null);
    const request = vi.fn().mockResolvedValue({
      data: { summary, students: [student()] },
      meta: { page: 2, limit: 20, totalItems: 21 },
    });
    return { data, request, api: createFeesApi({ data, request } as unknown as ApiClient) };
  };
  const scope = { institutionId: 'i1', academicYearId: '', classId: 'c5', sectionId: '' };

  it('leaves a year or section not chosen out of the question', async () => {
    const { api: fees, data } = client();
    await fees.applying(scope);
    expect(data).toHaveBeenCalledWith('fee-structures', {
      query: { institutionId: 'i1', classId: 'c5', academicYearId: undefined, sectionId: undefined },
    });
  });

  it('asks of a section when one is chosen', async () => {
    const { api: fees, data, request } = client();
    const ofSection = { ...scope, academicYearId: 'y1', sectionId: 's1' };
    await fees.applying(ofSection);
    expect(data).toHaveBeenCalledWith('fee-structures', { query: ofSection });
    await fees.summary({ ...ofSection, page: 1, limit: 20 });
    expect(request).toHaveBeenCalledWith('fees/summary', {
      query: expect.objectContaining({ academicYearId: 'y1', sectionId: 's1' }),
    });
  });

  it('reads one page of the students with the tiles of them all', async () => {
    const { api: fees, request } = client();
    const answer = await fees.summary({ ...scope, page: 2, limit: 20, paymentStatus: 1 });
    expect(request).toHaveBeenCalledWith('fees/summary', {
      query: expect.objectContaining({ classId: 'c5', page: 2, limit: 20, paymentStatus: 1 }),
    });
    expect(answer.summary).toEqual(summary);
    expect(answer.students.meta.totalItems).toBe(21);
  });
});
