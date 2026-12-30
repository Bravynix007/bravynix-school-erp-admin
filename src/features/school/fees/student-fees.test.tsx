import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { formatMoney } from '@/lib/format/money';
import { inEnglish, WordsProvider } from '@/words/words';
import { createFeesApi } from './fees-api';
import { ClassroomFeesScreen, StudentFeesScreen } from './student-fees-screen';
import type { FeeAccount, FeeReceipt, FeeTab } from './types';

const api = vi.hoisted(() => ({ account: vi.fn(), receiptLink: vi.fn() }));
vi.mock('./fees-api', async (original) => ({ ...(await original<object>()), feesApi: api }));
const students = vi.hoisted(() => ({ get: vi.fn(), getInClassroom: vi.fn() }));
vi.mock('../students/students-api', () => ({ studentsApi: students }));
const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const signedIn = vi.hoisted(() => ({ roleCode: 3 }));
vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { ...signedIn, societyId: 's1' } } } }),
}));

const receipt = (overrides: Partial<FeeReceipt> = {}): FeeReceipt => ({
  id: 'r1',
  receiptNo: 'GVS/2026-27/000001',
  amount: '12000.00',
  paidDate: '2026-06-10',
  paymentMode: 3,
  referenceNo: 'UPI-8841',
  receiptStatus: 1,
  isPdfReady: true,
  note: 'Paid at the office',
  cancelReason: null,
  ...overrides,
});

const account = (overrides: Partial<FeeAccount> = {}): FeeAccount => ({
  id: 'a1',
  version: 4,
  academicYearId: 'y2',
  summary: {
    totalPayableAmount: '35000.00',
    paidAmount: '12000.00',
    balanceAmount: '23000.00',
    paymentStatus: 2,
  },
  breakdown: {
    lines: [
      {
        categoryId: 'c1',
        categoryName: 'Tuition',
        baseAmount: '30000.00',
        structureDiscountAmount: '2000.00',
        studentDiscountAmount: '0.00',
        netAmount: '28000.00',
      },
      {
        categoryId: 'c2',
        categoryName: 'Transport',
        baseAmount: '12000.00',
        structureDiscountAmount: '0.00',
        studentDiscountAmount: '0.00',
        netAmount: '12000.00',
      },
    ],
    baseAmount: '42000.00',
    categoryDiscountAmount: '2000.00',
    additionalConcessionAmount: '5000.00',
    concessionNote: 'Sibling concession',
  },
  instalments: [
    {
      instalmentNo: 1,
      dueDate: '2026-06-15',
      amountDue: '17500.00',
      amountPaid: '12000.00',
      status: 'overdue',
    },
    { instalmentNo: 2, dueDate: '2026-11-15', amountDue: '17500.00', amountPaid: '0.00', status: 'upcoming' },
  ],
  receipts: [receipt()],
  ...overrides,
});

const YEARS = [
  { id: 'y2', name: '2026-2027', isCurrent: true },
  { id: 'y1', name: '2025-2026', isCurrent: false },
];
const tab = (of: FeeAccount | null = account()): FeeTab => ({ account: of, years: YEARS });

const refused = (status: number, code: string) => new ApiError(status, code, 'refused', 'req-1');

beforeEach(() => {
  vi.resetAllMocks();
  signedIn.roleCode = 3;
  const student = { id: 'st1', institutionId: 'i1', firstName: 'Asha', lastName: 'Rao' };
  students.get.mockResolvedValue(student);
  students.getInClassroom.mockResolvedValue(student);
  api.account.mockResolvedValue(tab());
});

function show(Screen = StudentFeesScreen, address = 'id=st1') {
  window.history.replaceState(null, '', `/school/students/fees?${address}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  render(
    <QueryClientProvider client={client}>
      <WordsProvider>
        <Screen />
      </WordsProvider>
    </QueryClientProvider>,
  );
}

const cardOf = async (title: Parameters<typeof inEnglish>[0]) =>
  within((await screen.findByRole('heading', { level: 2, name: inEnglish(title) })).parentElement!);
const downloadOf = (number: string) =>
  screen.getByRole('button', { name: inEnglish('feesReceiptDownloadLabel', { number }) });

describe('a student’s fees', () => {
  it('shows what is payable, paid and left, with how far the paying has got', async () => {
    show();
    const summary = await cardOf('feesSummaryTitle');
    expect(summary.getByText(inEnglish('feesStatusPartiallyPaid'))).toBeInTheDocument();
    for (const amount of ['35000.00', '12000.00', '23000.00']) {
      expect(summary.getByText(formatMoney(amount))).toBeInTheDocument();
    }
    expect(api.account).toHaveBeenCalledWith('st1', '');
  });

  it('shows each instalment with where it stands, and what is paid of one part paid', async () => {
    show();
    const instalments = await cardOf('feesInstalmentsTitle');
    expect(instalments.getByText(inEnglish('feesInstalmentOverdue'))).toBeInTheDocument();
    expect(instalments.getByText(inEnglish('feesInstalmentUpcoming'))).toBeInTheDocument();
    expect(instalments.getByText(inEnglish('feesInstalmentDue', { date: '15-06-2026' }))).toBeInTheDocument();
    expect(
      instalments.getAllByText(
        inEnglish('feesInstalmentPaidOf', {
          paid: formatMoney('12000.00'),
          due: formatMoney('17500.00'),
        }),
      ),
    ).toHaveLength(1);
  });

  it('breaks the total down by category, with every discount', async () => {
    show();
    const breakdown = await cardOf('feesBreakdownFullTitle');
    const line = breakdown.getByText('Tuition').closest('dt')!;
    expect(line).toHaveTextContent(inEnglish('feesLineBase', { amount: formatMoney('30000.00') }));
    expect(line).toHaveTextContent(
      inEnglish('feesLineStructureDiscount', { amount: formatMoney('2000.00') }),
    );
    expect(breakdown.getByText(formatMoney('-5000.00'))).toBeInTheDocument();
    expect(
      breakdown.getByText(inEnglish('feesConcessionNote', { note: 'Sibling concession' })),
    ).toBeInTheDocument();
    expect(breakdown.getByText(inEnglish('feesBaseFee'))).toBeInTheDocument();
    expect(breakdown.getByText(inEnglish('feesTotalPaid'))).toBeInTheDocument();
  });

  it('lists each receipt, a cancelled one marked with why', async () => {
    api.account.mockResolvedValue(
      tab(
        account({
          receipts: [receipt({ receiptStatus: 0, cancelReason: 'Wrong student', note: null })],
        }),
      ),
    );
    show();
    const receipts = await cardOf('feesReceiptsTitle');
    expect(receipts.getByText(inEnglish('feesReceiptCancelled'))).toBeInTheDocument();
    expect(
      receipts.getByText(inEnglish('feesReceiptCancelReason', { reason: 'Wrong student' })),
    ).toBeInTheDocument();
    expect(receipts.getByText(inEnglish('feesReceiptReference', { number: 'UPI-8841' }))).toBeInTheDocument();
    expect(
      receipts.getByText(
        inEnglish('feesReceiptMeta', { mode: inEnglish('feesModeUpi'), date: '10-06-2026' }),
      ),
    ).toBeInTheDocument();
  });

  it('downloads a receipt through a link asked for then, once for a double press', async () => {
    api.receiptLink.mockResolvedValue({ url: 'https://files.school.test/r1.pdf' });
    show();
    await cardOf('feesReceiptsTitle');
    const button = downloadOf('GVS/2026-27/000001');
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(openDownload).toHaveBeenCalledWith('https://files.school.test/r1.pdf'));
    expect(api.receiptLink).toHaveBeenCalledTimes(1);
    expect(api.receiptLink).toHaveBeenCalledWith('r1', expect.anything());
    // And again, once that one has ended.
    await userEvent.click(button);
    await waitFor(() => expect(api.receiptLink).toHaveBeenCalledTimes(2));
  });

  it('asks for no link while the PDF is still being made', async () => {
    api.account.mockResolvedValue(tab(account({ receipts: [receipt({ isPdfReady: false })] })));
    show();
    await cardOf('feesReceiptsTitle');
    expect(screen.getByText(inEnglish('feesReceiptPreparing'))).toBeInTheDocument();
    await userEvent.click(downloadOf('GVS/2026-27/000001'));
    expect(api.receiptLink).not.toHaveBeenCalled();
  });

  it('says why a receipt could not be downloaded', async () => {
    api.receiptLink.mockRejectedValue(refused(409, 'FILE_NOT_READY'));
    show();
    await cardOf('feesReceiptsTitle');
    await userEvent.click(downloadOf('GVS/2026-27/000001'));
    expect(await screen.findByText(inEnglish('errorFeeReceiptNotReady'))).toBeInTheDocument();
    expect(openDownload).not.toHaveBeenCalled();
  });

  it('says when nothing has been paid', async () => {
    api.account.mockResolvedValue(tab(account({ receipts: [] })));
    show();
    expect(await screen.findByText(inEnglish('feesReceiptsEmpty'))).toBeInTheDocument();
  });

  it('says when no structure bills the student that year', async () => {
    api.account.mockResolvedValue(tab(null));
    show();
    expect(await screen.findByText(inEnglish('feesTabNoStructureTitle'))).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: inEnglish('feesFilterYear') })).toHaveValue('y2');
  });

  it('reads the year picked, keeping the years to choose from', async () => {
    show();
    await cardOf('feesSummaryTitle');
    api.account.mockResolvedValue(tab(account({ id: 'a0', academicYearId: 'y1', receipts: [] })));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: inEnglish('feesFilterYear') }), 'y1');
    expect(await screen.findByText(inEnglish('feesReceiptsEmpty'))).toBeInTheDocument();
    expect(api.account).toHaveBeenLastCalledWith('st1', 'y1');
    expect(screen.getByRole('combobox', { name: inEnglish('feesFilterYear') })).toHaveValue('y1');
  });

  it('reads the current year when the one in the address is gone', async () => {
    api.account.mockImplementation((_: string, year: string) =>
      year ? Promise.reject(refused(404, 'NOT_FOUND')) : Promise.resolve(tab()),
    );
    show(StudentFeesScreen, 'id=st1&year=gone');
    expect(await cardOf('feesSummaryTitle')).toBeTruthy();
    expect(window.location.search).toBe('?id=st1');
  });

  it('says a read that failed, and reads again when asked', async () => {
    api.account.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    expect(await cardOf('feesSummaryTitle')).toBeTruthy();
  });

  it('tells a teacher the page is not theirs', async () => {
    signedIn.roleCode = 4;
    api.account.mockRejectedValue(refused(403, 'FORBIDDEN'));
    show(ClassroomFeesScreen);
    expect(await screen.findByText(inEnglish('feesTabNotAuthorized'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('retry') })).not.toBeInTheDocument();
  });

  it('keeps the keyboard on the page when the student is read on Try again', async () => {
    students.get.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await waitFor(() => expect(screen.queryByRole('button', { name: inEnglish('retry') })).toBeNull());
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe('the requests for a student’s fees', () => {
  it('reads the account of a year with the years beside it', async () => {
    const request = vi.fn().mockResolvedValue({ data: null, meta: { years: YEARS } });
    const fees = createFeesApi({ request } as unknown as ApiClient);
    await expect(fees.account('st1', '')).resolves.toEqual({ account: null, years: YEARS });
    expect(request).toHaveBeenCalledWith('students/st1/fee-account', {
      query: { academicYearId: undefined },
    });
  });

  it('asks for a receipt’s link', async () => {
    const data = vi.fn().mockResolvedValue({ url: 'x' });
    await createFeesApi({ data } as unknown as ApiClient).receiptLink('r1');
    expect(data).toHaveBeenCalledWith('fee-receipts/r1/download');
  });
});
