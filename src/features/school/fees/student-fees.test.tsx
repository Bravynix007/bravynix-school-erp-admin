import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { todayIst } from '@/lib/format/date';
import { formatMoney } from '@/lib/format/money';
import { setLanguage } from '@/words/language';
import { inEnglish, WordsProvider } from '@/words/words';
import { createFeesApi } from './fees-api';
import { ClassroomFeesScreen, StudentFeesScreen } from './student-fees-screen';
import type { FeeAccount, FeeReceipt, FeeTab } from './types';

const api = vi.hoisted(() => ({
  account: vi.fn(),
  receiptLink: vi.fn(),
  pay: vi.fn(),
  cancel: vi.fn(),
  setConcession: vi.fn(),
  revertConcession: vi.fn(),
  setLineDiscount: vi.fn(),
  setInstalments: vi.fn(),
}));
vi.mock('./fees-api', async (original) => ({ ...(await original<object>()), feesApi: api }));
const students = vi.hoisted(() => ({ get: vi.fn(), getInClassroom: vi.fn() }));
vi.mock('../students/students-api', () => ({ studentsApi: students }));
const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));
const uploadDocument = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-picture', () => ({ uploadDocument }));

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

const refused = (status: number, code: string, fields: { field: string; code: string }[] = []) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    fields.map((one) => ({ ...one, message: 'server words' })),
  );

beforeEach(() => {
  vi.resetAllMocks();
  signedIn.roleCode = 3;
  const student = { id: 'st1', institutionId: 'i1', firstName: 'Asha', lastName: 'Rao' };
  students.get.mockResolvedValue(student);
  students.getInClassroom.mockResolvedValue(student);
  api.account.mockResolvedValue(tab());
  api.pay.mockResolvedValue({ receipt: { receiptNo: 'GVS/2026-27/000002' } });
  api.cancel.mockResolvedValue({});
  for (const change of [api.setConcession, api.revertConcession, api.setLineDiscount, api.setInstalments]) {
    change.mockResolvedValue(account({ version: 5 }));
  }
  uploadDocument.mockResolvedValue('file-1');
});

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });

function show(Screen = StudentFeesScreen, address = 'id=st1', client = newClient()) {
  window.history.replaceState(null, '', `/school/students/fees?${address}`);
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <Screen />
        </WordsProvider>
      </ToastProvider>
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

  describe('while a receipt’s PDF is being drawn', () => {
    const waiting = tab(account({ receipts: [receipt({ isPdfReady: false })] }));
    const pass = (milliseconds: number) => act(() => vi.advanceTimersByTimeAsync(milliseconds));

    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => vi.useRealTimers());

    it('looks again by itself, turns Download on when the PDF is there and then stops looking', async () => {
      api.account.mockResolvedValueOnce(waiting).mockResolvedValueOnce(waiting);
      show();
      await cardOf('feesReceiptsTitle');
      const download = downloadOf('GVS/2026-27/000001');
      expect(download).toHaveAttribute('aria-disabled', 'true');
      await pass(3000);
      expect(download).toHaveAttribute('aria-disabled', 'true');
      await pass(3000);
      await waitFor(() => expect(download).not.toHaveAttribute('aria-disabled'));
      expect(screen.queryByText(inEnglish('feesReceiptPreparing'))).not.toBeInTheDocument();
      await pass(30_000);
      expect(api.account).toHaveBeenCalledTimes(3);
    });

    it('gives up after a minute, and waits afresh for a later receipt', async () => {
      api.account.mockResolvedValue(waiting);
      const client = newClient();
      show(StudentFeesScreen, 'id=st1', client);
      await cardOf('feesReceiptsTitle');
      await pass(90_000);
      expect(api.account).toHaveBeenCalledTimes(21);
      await pass(30_000);
      expect(api.account).toHaveBeenCalledTimes(21);

      const later = receipt({ id: 'r2', receiptNo: 'GVS/2026-27/000002', isPdfReady: false });
      api.account.mockResolvedValue(tab(account({ receipts: [receipt({ isPdfReady: false }), later] })));
      await act(() => client.invalidateQueries());
      await pass(90_000);
      expect(api.account).toHaveBeenCalledTimes(42);
    });

    it('stops looking when a look fails', async () => {
      api.account.mockResolvedValueOnce(waiting).mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
      show();
      await cardOf('feesReceiptsTitle');
      await pass(60_000);
      expect(api.account.mock.calls.length).toBeLessThanOrEqual(3);
    });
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

const button = (word: Parameters<typeof inEnglish>[0]) =>
  screen.getByRole('button', { name: inEnglish(word) });
const dialog = () => within(screen.getByRole('dialog'));
const amountBox = () => dialog().getByRole('textbox', { name: /^Amount received/ });
const referenceBox = () => dialog().getByRole('textbox', { name: /^Reference number/ });
const modeBox = () => dialog().getByRole('combobox', { name: /^Payment mode/ });
const dateBox = () => screen.getByRole('dialog').querySelector<HTMLInputElement>('input[type="date"]')!;
const save = () => userEvent.click(dialog().getByRole('button', { name: inEnglish('feesPaymentSave') }));
const proofInput = () => screen.getByLabelText(inEnglish('filesChooseDocument'), { selector: 'input' });
const proof = new File(['x'], 'slip.pdf', { type: 'application/pdf' });

async function startPayment() {
  show();
  await userEvent.click(await screen.findByRole('button', { name: inEnglish('feesRecordPayment') }));
}
const sent = () => api.pay.mock.calls.map(([, body]) => body);
const keys = () => api.pay.mock.calls.map(([, , key]) => key);

describe('recording a payment', () => {
  it('records what was typed, says the receipt’s number and reads the fees again', async () => {
    await startPayment();
    expect(
      dialog().getByText(inEnglish('feesPaymentHint', { amount: formatMoney('23000.00') })),
    ).toBeInTheDocument();
    await userEvent.type(amountBox(), '5000');
    await userEvent.selectOptions(modeBox(), '3');
    await userEvent.type(referenceBox(), ' UPI-1 ');
    await userEvent.type(dialog().getByRole('textbox', { name: /^Note/ }), ' At the office ');
    await save();
    expect(
      await screen.findByText(inEnglish('feesPaymentRecorded', { number: 'GVS/2026-27/000002' })),
    ).toBeInTheDocument();
    expect(api.pay).toHaveBeenCalledWith(
      'a1',
      {
        amount: '5000.00',
        paidDate: todayIst(),
        paymentMode: 3,
        referenceNo: 'UPI-1',
        note: 'At the office',
        proofFileId: undefined,
      },
      expect.stringMatching(/.{8}/),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.account).toHaveBeenCalledTimes(2);
  });

  it('takes the whole balance in cash, with no reference, on an earlier day', async () => {
    await startPayment();
    await userEvent.type(amountBox(), '23000.00');
    fireEvent.change(dateBox(), { target: { value: '2026-06-12' } });
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalled());
    expect(sent()[0]).toMatchObject({ amount: '23000.00', paidDate: '2026-06-12', paymentMode: 1 });
    expect(sent()[0]!.referenceNo).toBeUndefined();
  });

  it('says what is wrong before anything is sent', async () => {
    await startPayment();
    await userEvent.selectOptions(modeBox(), '4');
    fireEvent.change(dateBox(), { target: { value: '2999-01-01' } });
    await save();
    for (const word of ['feesProblemAmount', 'feesProblemFutureDate', 'feesProblemReference'] as const) {
      expect(dialog().getByText(inEnglish(word))).toBeInTheDocument();
    }
    await userEvent.type(amountBox(), '23000.01');
    fireEvent.change(dateBox(), { target: { value: '' } });
    await save();
    expect(dialog().getByText(inEnglish('feesProblemExceedsBalance'))).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('errorFieldRequired'))).toBeInTheDocument();
    // The browser gives no value for a date typed in part, and says so in its validity.
    Object.defineProperty(dateBox(), 'validity', { value: { badInput: true }, configurable: true });
    await save();
    expect(dialog().getByText(inEnglish('webDateIncomplete'))).toBeInTheDocument();
    expect(api.pay).not.toHaveBeenCalled();
  });

  it('takes no payment of nothing', async () => {
    await startPayment();
    await userEvent.type(amountBox(), '0.00');
    await save();
    expect(dialog().getByText(inEnglish('feesProblemAmount'))).toBeInTheDocument();
    expect(api.pay).not.toHaveBeenCalled();
  });

  it('offers cash, bank transfer, UPI and cheque, and nothing online', async () => {
    await startPayment();
    expect(
      within(modeBox())
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(
      (['feesModeCash', 'feesModeBankTransfer', 'feesModeUpi', 'feesModeCheque'] as const).map((word) =>
        inEnglish(word),
      ),
    );
  });

  it.each(['2', '3', '4'])('asks for a reference of mode %s, which spaces are not', async (mode) => {
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await userEvent.selectOptions(modeBox(), mode);
    expect(referenceBox()).toHaveAttribute('aria-required', 'true');
    await userEvent.type(referenceBox(), '   ');
    await save();
    expect(dialog().getByText(inEnglish('feesProblemReference'))).toBeInTheDocument();
    expect(api.pay).not.toHaveBeenCalled();
  });

  it('marks what has to be filled in, and holds each text to what the API takes', async () => {
    await startPayment();
    expect(amountBox()).toHaveAttribute('aria-required', 'true');
    expect(dateBox()).toHaveAttribute('aria-required', 'true');
    expect(referenceBox()).not.toHaveAttribute('aria-required');
    expect(referenceBox()).toHaveAttribute('maxlength', '100');
    expect(dialog().getByRole('textbox', { name: /^Note/ })).toHaveAttribute('maxlength', '500');
  });

  it('drops each problem once what it is about is changed', async () => {
    await startPayment();
    await userEvent.selectOptions(modeBox(), '4');
    fireEvent.change(dateBox(), { target: { value: '2999-01-01' } });
    await save();
    const said = (word: Parameters<typeof inEnglish>[0]) => dialog().queryByText(inEnglish(word));
    await userEvent.type(amountBox(), '1');
    expect(said('feesProblemAmount')).not.toBeInTheDocument();
    expect(said('feesProblemFutureDate')).toBeInTheDocument();
    fireEvent.change(dateBox(), { target: { value: '2026-06-12' } });
    expect(said('feesProblemFutureDate')).not.toBeInTheDocument();
    expect(said('feesProblemReference')).toBeInTheDocument();
    await userEvent.selectOptions(modeBox(), '2');
    expect(said('feesProblemReference')).not.toBeInTheDocument();
    await save();
    await userEvent.type(referenceBox(), 'N');
    expect(said('feesProblemReference')).not.toBeInTheDocument();
  });

  it('drops a refused proof once another is chosen', async () => {
    api.pay.mockRejectedValue(
      refused(422, 'INVALID_VALUE', [{ field: 'proofFileId', code: 'INVALID_VALUE' }]),
    );
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await save();
    await dialog().findByText(inEnglish('errorFeeProofInvalid'));
    await userEvent.upload(proofInput(), proof);
    await waitFor(() =>
      expect(dialog().queryByText(inEnglish('errorFeeProofInvalid'))).not.toBeInTheDocument(),
    );
  });

  it('cannot be sent again or closed while it is on its way', async () => {
    api.pay.mockReturnValue(new Promise(() => {}));
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await save();
    const send = dialog().getByRole('button', { name: inEnglish('feesPaymentSave') });
    await waitFor(() => expect(send).toHaveAttribute('aria-busy', 'true'));
    expect(dialog().getByRole('button', { name: inEnglish('cancel') })).toBeDisabled();
  });

  it('holds the payment to what is left as last read, not as it was when begun', async () => {
    api.pay.mockRejectedValue(refused(422, 'AMOUNT_EXCEEDS_BALANCE'));
    await startPayment();
    const less = account();
    api.account.mockResolvedValue(
      tab(account({ summary: { ...less.summary, paidAmount: '25000.00', balanceAmount: '10000.00' } })),
    );
    await userEvent.type(amountBox(), '20000');
    await save();
    expect(
      await dialog().findByText(inEnglish('feesPaymentHint', { amount: formatMoney('10000.00') })),
    ).toBeInTheDocument();
    await save();
    expect(dialog().getByText(inEnglish('feesProblemExceedsBalance'))).toBeInTheDocument();
    expect(api.pay).toHaveBeenCalledTimes(1);
  });

  it('sends a payment again under its key although the balance read since has it off', async () => {
    api.pay.mockImplementationOnce(() => Promise.reject(ApiError.network(new Error('offline'))));
    await startPayment();
    const paid = account();
    api.account.mockResolvedValue(
      tab(account({ summary: { ...paid.summary, paidAmount: '35000.00', balanceAmount: '0.00' } })),
    );
    await userEvent.type(amountBox(), '23000');
    await save();
    expect(
      await dialog().findByText(inEnglish('feesPaymentHint', { amount: formatMoney('0.00') })),
    ).toBeInTheDocument();
    await save();
    expect(
      await screen.findByText(inEnglish('feesPaymentRecorded', { number: 'GVS/2026-27/000002' })),
    ).toBeInTheDocument();
    expect(keys()[1]).toBe(keys()[0]);
  });

  it('keeps to the account it was begun on when another is read', async () => {
    api.pay.mockRejectedValue(refused(422, 'ACCOUNT_CLOSED'));
    await startPayment();
    const other = account();
    api.account.mockResolvedValue(
      tab(account({ id: 'a9', summary: { ...other.summary, balanceAmount: '10.00' } })),
    );
    await userEvent.type(amountBox(), '5000');
    await save();
    await waitFor(() => expect(api.account).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(
      dialog().getByText(inEnglish('feesPaymentHint', { amount: formatMoney('23000.00') })),
    ).toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalledTimes(2));
    expect(api.pay.mock.calls[1]![0]).toBe('a1');
  });

  it('takes no more than ten digits of rupees', async () => {
    await startPayment();
    await userEvent.type(amountBox(), '12345678901.50');
    expect(amountBox()).toHaveValue('1234567890.50');
  });

  it('sends one payment for a double press', async () => {
    api.pay.mockReturnValue(new Promise(() => {}));
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    const press = dialog().getByRole('button', { name: inEnglish('feesPaymentSave') });
    act(() => {
      press.click();
      press.click();
    });
    await waitFor(() => expect(api.pay).toHaveBeenCalled());
    expect(api.pay).toHaveBeenCalledTimes(1);
  });

  it('keeps the key while the first try may have landed, and takes a new one after a refusal', async () => {
    api.pay.mockImplementationOnce(() => Promise.reject(ApiError.network(new Error('offline'))));
    api.pay.mockImplementationOnce(() => Promise.reject(refused(422, 'ACCOUNT_CLOSED')));
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalledTimes(1));
    await save();
    expect(await dialog().findByText(inEnglish('errorFeeAccountClosed'))).toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalledTimes(3));
    expect(keys()[1]).toBe(keys()[0]);
    expect(keys()[2]).not.toBe(keys()[1]);
  });

  it.each([
    ['NOT_FOUND', 'errorFeeStudentNotFound'],
    ['AMOUNT_EXCEEDS_BALANCE', 'errorFeeAmountExceedsBalance'],
    ['ACCOUNT_CLOSED', 'errorFeeAccountClosed'],
    ['DATE_IN_FUTURE', 'errorFeeDateInFuture'],
    ['DATE_OUTSIDE_CURRENT_YEAR', 'errorFeeDateBeforeYear'],
    ['INVALID_VALUE', 'errorFeeProofInvalid'],
    ['IDEMPOTENCY_KEY_REUSED', 'webFeeKeyReused'],
    ['IDEMPOTENCY_KEY_REQUIRED', 'errorFeeKeyRequired'],
    ['IDEMPOTENCY_IN_PROGRESS', 'errorFeePaymentInProgress'],
    ['ALREADY_CANCELLED', 'errorFeeAlreadyCancelled'],
  ] as const)('says %s in the app’s words, and reads the account again', async (code, word) => {
    api.pay.mockRejectedValue(refused(422, code));
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await save();
    expect(await dialog().findByText(inEnglish(word))).toBeInTheDocument();
    expect(api.account).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['amount', 'AMOUNT_EXCEEDS_BALANCE', 'feesProblemExceedsBalance'],
    ['amount', 'OUT_OF_RANGE', 'feesProblemAmount'],
    ['referenceNo', 'REQUIRED', 'feesProblemReference'],
    ['proofFileId', 'INVALID_VALUE', 'errorFeeProofInvalid'],
  ] as const)('says a refusal of %s (%s) under the field', async (field, code, word) => {
    api.pay.mockRejectedValue(refused(422, code, [{ field, code }]));
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await save();
    expect(await dialog().findByText(inEnglish(word))).toBeInTheDocument();
    expect(screen.queryByText('server words')).not.toBeInTheDocument();
  });

  it('sends the proof chosen, uploaded as a payment proof of the school', async () => {
    await startPayment();
    await userEvent.upload(proofInput(), proof);
    await waitFor(() => expect(uploadDocument).toHaveBeenCalled());
    expect(uploadDocument).toHaveBeenCalledWith({ purpose: 7, institutionId: 'i1' }, proof);
    await userEvent.type(amountBox(), '5000');
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalled());
    expect(sent()[0]!.proofFileId).toBe('file-1');
  });

  it('records nothing while the proof is on its way, or waits to be sent again', async () => {
    let fail = () => {};
    uploadDocument.mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail = () => reject(ApiError.network(new Error('offline')));
        }),
    );
    await startPayment();
    await userEvent.type(amountBox(), '5000');
    await userEvent.upload(proofInput(), proof);
    await save();
    act(() => fail());
    await dialog().findByRole('button', { name: inEnglish('retry') });
    await save();
    expect(api.pay).not.toHaveBeenCalled();
    // Taken away, it holds nothing up.
    await userEvent.click(button('filesRemoveDocument'));
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalled());
    expect(sent()[0]!.proofFileId).toBeUndefined();
  });

  it('records without a proof that would be refused again', async () => {
    uploadDocument.mockRejectedValue(refused(415, 'FILE_TYPE_NOT_ALLOWED'));
    await startPayment();
    await userEvent.upload(proofInput(), proof);
    expect(await dialog().findByText(inEnglish('errorFileTypeNotAllowed'))).toBeInTheDocument();
    await userEvent.type(amountBox(), '5000');
    await save();
    await waitFor(() => expect(api.pay).toHaveBeenCalled());
  });

  it('keeps the keyboard on the page when the balance is paid off', async () => {
    await startPayment();
    api.account.mockResolvedValue(
      tab(
        account({
          summary: {
            totalPayableAmount: '35000.00',
            paidAmount: '35000.00',
            balanceAmount: '0.00',
            paymentStatus: 3,
          },
        }),
      ),
    );
    await userEvent.type(amountBox(), '23000');
    await save();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: inEnglish('feesRecordPayment') })).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it.each([
    ['another account', () => tab(account({ id: 'a9' }))],
    ['no account', () => tab(null)],
  ])('keeps a refusal on screen when the account is read as %s', async (_, after) => {
    api.pay.mockRejectedValue(refused(422, 'ACCOUNT_CLOSED'));
    await startPayment();
    api.account.mockResolvedValue(after());
    await userEvent.type(amountBox(), '5000');
    await save();
    expect(await dialog().findByText(inEnglish('errorFeeAccountClosed'))).toBeInTheDocument();
    await waitFor(() => expect(api.account).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(dialog().getByText(inEnglish('errorFeeAccountClosed'))).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('is offered to nobody but an Owner or an Admin', async () => {
    signedIn.roleCode = 4;
    show(ClassroomFeesScreen);
    await cardOf('feesSummaryTitle');
    expect(screen.queryByRole('button', { name: inEnglish('feesRecordPayment') })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: `${inEnglish('feesReceiptCancel')} GVS/2026-27/000001`,
      }),
    ).not.toBeInTheDocument();
  });
});

describe('cancelling a receipt', () => {
  const number = 'GVS/2026-27/000001';
  const reasonBox = () => dialog().getByRole('textbox', { name: inEnglish('feesCancelReasonField') });
  const confirm = () =>
    userEvent.click(dialog().getByRole('button', { name: inEnglish('feesReceiptCancel') }));

  async function startCancel() {
    show();
    await userEvent.click(
      await screen.findByRole('button', { name: `${inEnglish('feesReceiptCancel')} ${number}` }),
    );
  }
  const cancelledNow = () =>
    api.account.mockResolvedValue(
      tab(account({ receipts: [receipt({ receiptStatus: 0, cancelReason: 'Entered twice' })] })),
    );

  it('asks for a reason of five characters, then cancels and reads the fees again', async () => {
    await startCancel();
    await userEvent.type(reasonBox(), ' abc ');
    await confirm();
    expect(dialog().getByText(inEnglish('feesCancelReasonTooShort'))).toBeInTheDocument();
    expect(api.cancel).not.toHaveBeenCalled();
    cancelledNow();
    await userEvent.clear(reasonBox());
    await userEvent.type(reasonBox(), ' Entered twice ');
    await confirm();
    expect(await screen.findByText(inEnglish('feesCancelDone', { number }))).toBeInTheDocument();
    expect(api.cancel).toHaveBeenCalledWith('r1', 'Entered twice');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // A cancelled receipt stays, and is not cancelled twice.
    expect(screen.getByText(inEnglish('feesReceiptCancelled'))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: `${inEnglish('feesReceiptCancel')} ${number}` }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says that someone else cancelled it first, and shows it so', async () => {
    api.cancel.mockRejectedValue(refused(409, 'ALREADY_CANCELLED'));
    await startCancel();
    cancelledNow();
    await userEvent.type(reasonBox(), 'Entered twice');
    await confirm();
    expect(await screen.findByText(inEnglish('feesCancelAlready'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesReceiptCancelled'))).toBeInTheDocument();
  });

  it('keeps the question open with any other refusal', async () => {
    api.cancel.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await startCancel();
    await userEvent.type(reasonBox(), 'Entered twice');
    await confirm();
    expect(await dialog().findByText(inEnglish('errorFeeStudentNotFound'))).toBeInTheDocument();
    expect(reasonBox()).toHaveValue('Entered twice');
  });

  it('asks about the receipt by its number', async () => {
    await startCancel();
    expect(
      screen.getByRole('dialog', { name: inEnglish('feesCancelTitle', { number }) }),
    ).toBeInTheDocument();
  });

  it('cannot be sent again or closed while it is on its way', async () => {
    api.cancel.mockReturnValue(new Promise(() => {}));
    await startCancel();
    await userEvent.type(reasonBox(), 'Entered twice');
    await confirm();
    const send = dialog().getByRole('button', { name: inEnglish('feesReceiptCancel') });
    await waitFor(() => expect(send).toHaveAttribute('aria-busy', 'true'));
    expect(dialog().getByRole('button', { name: inEnglish('feesCancelKeep') })).toBeDisabled();
  });

  it('cancels on a second try after a refusal', async () => {
    api.cancel.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await startCancel();
    await userEvent.type(reasonBox(), 'Entered twice');
    await confirm();
    await waitFor(() => expect(api.cancel).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(dialog().getByRole('button', { name: inEnglish('feesReceiptCancel') })).not.toHaveAttribute(
        'aria-busy',
      ),
    );
    cancelledNow();
    await confirm();
    expect(await screen.findByText(inEnglish('feesCancelDone', { number }))).toBeInTheDocument();
    expect(api.cancel).toHaveBeenCalledTimes(2);
  });

  describe('in a language that puts the number inside the sentence', () => {
    afterEach(() => setLanguage('en'));

    it('names the button with its own words first, then the number', async () => {
      setLanguage('hi');
      show();
      const button = await screen.findByRole('button', { name: `रसीद रद्द करें ${number}` });
      expect(button).toHaveTextContent('रसीद रद्द करें');
    });
  });

  it('sends nothing when the receipt is kept, and keeps the keyboard on the page', async () => {
    await startCancel();
    await userEvent.click(button('feesCancelKeep'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.cancel).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const inDialog = (name: string) => userEvent.click(dialog().getByRole('button', { name }));
const box = (name: RegExp) => dialog().getByRole('textbox', { name });
const saveChange = () => inDialog(inEnglish('feesAdjustSave'));
const editLine = (category: string) => inEnglish('feesLineDiscountEditLabel', { category });

async function startChange(name = inEnglish('feesModify')) {
  show();
  await userEvent.click(await screen.findByRole('button', { name }));
}

describe('changing a student’s fees', () => {
  const discountBox = () => box(/^Additional discount/);
  const noteBox = () => box(/^Note/);
  const newTotal = () => dialog().getByText(inEnglish('feesNewTotalPayable')).nextElementSibling!.textContent;

  it('is offered to nobody but an Owner or an Admin', async () => {
    signedIn.roleCode = 4;
    show(ClassroomFeesScreen);
    await cardOf('feesSummaryTitle');
    for (const name of [
      inEnglish('feesModify'),
      inEnglish('feesInstalmentsEdit'),
      inEnglish('feesRevert'),
      editLine('Tuition'),
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('starts on the discount and note there are, and sends what is typed with the version', async () => {
    await startChange();
    expect(discountBox()).toHaveValue('5000.00');
    expect(noteBox()).toHaveValue('Sibling concession');
    expect(newTotal()).toBe(formatMoney('35000.00'));
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '1000');
    expect(newTotal()).toBe(formatMoney('39000.00'));
    await userEvent.clear(noteBox());
    await userEvent.type(noteBox(), ' Staff child ');
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustSaved'))).toBeInTheDocument();
    expect(api.setConcession).toHaveBeenCalledWith('a1', {
      version: 4,
      additionalConcessionAmount: '1000.00',
      concessionNote: 'Staff child',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.account).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('takes the discount and its note off when both are left empty', async () => {
    await startChange();
    await userEvent.clear(discountBox());
    await userEvent.clear(noteBox());
    await saveChange();
    await waitFor(() => expect(api.setConcession).toHaveBeenCalled());
    expect(api.setConcession.mock.calls[0]![1]).toEqual({
      version: 4,
      additionalConcessionAmount: '0.00',
      concessionNote: undefined,
    });
  });

  it('takes a discount of all the categories leave to pay, and no more', async () => {
    await startChange();
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '40000.01');
    expect(newTotal()).toBe('—');
    await saveChange();
    expect(dialog().getByText(inEnglish('feesProblemExceedsTotal'))).toBeInTheDocument();
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '.');
    await saveChange();
    expect(dialog().getByText(inEnglish('feesProblemAmount'))).toBeInTheDocument();
    expect(api.setConcession).not.toHaveBeenCalled();
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '40000');
    expect(newTotal()).toBe(formatMoney('0.00'));
    await saveChange();
    await waitFor(() => expect(api.setConcession).toHaveBeenCalled());
  });

  it('takes no more than ten digits of rupees', async () => {
    await startChange();
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '12345678901');
    expect(discountBox()).toHaveValue('1234567890');
  });

  it('says a discount the server refuses under its field', async () => {
    api.setConcession.mockRejectedValue(
      refused(422, 'DISCOUNT_EXCEEDS_TOTAL', [
        { field: 'additionalConcessionAmount', code: 'DISCOUNT_EXCEEDS_TOTAL' },
      ]),
    );
    await startChange();
    await saveChange();
    expect(await dialog().findByText(inEnglish('errorFeeDiscountExceedsTotal'))).toBeInTheDocument();
    expect(screen.queryByText('server words')).not.toBeInTheDocument();
  });

  it('closes and says so when someone else changed the fees first', async () => {
    api.setConcession.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await startChange();
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustOutdated'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.account).toHaveBeenCalledTimes(2);
  });

  // Pinned here, not read from the table under test.
  it.each([
    ['NOT_FOUND', 'errorFeeStudentNotFound'],
    ['FILE_NOT_READY', 'errorFeeReceiptNotReady'],
    ['DISCOUNT_EXCEEDS_TOTAL', 'errorFeeDiscountExceedsTotal'],
    ['INSTALMENTS_DONT_ADD_UP', 'errorFeeInstalmentsDontAdd'],
    ['WOULD_OVERPAY', 'errorFeeAccountWouldOverpay'],
    ['REFERENCE_INACTIVE', 'errorFeeYearClosed'],
  ] as const)('says %s in the app’s words, even once the account is read as another', async (code, word) => {
    api.setConcession.mockRejectedValue(refused(422, code));
    await startChange();
    api.account.mockResolvedValue(tab(account({ id: 'a9' })));
    await saveChange();
    await waitFor(() => expect(api.account).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(dialog().getByText(inEnglish(word as 'errorGeneric'))).toBeInTheDocument();
  });

  it('sends one change for a double press, and none when cancelled', async () => {
    await startChange();
    await inDialog(inEnglish('cancel'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.setConcession).not.toHaveBeenCalled();
    api.setConcession.mockReturnValue(new Promise(() => {}));
    await press(inEnglish('feesModify'));
    const save = dialog().getByRole('button', { name: inEnglish('feesAdjustSave') });
    act(() => {
      save.click();
      save.click();
    });
    await waitFor(() => expect(api.setConcession).toHaveBeenCalled());
    expect(api.setConcession).toHaveBeenCalledTimes(1);
  });

  it('gives a discount on one category, up to what it costs after the structure’s own', async () => {
    await startChange(editLine('Tuition'));
    expect(
      screen.getByRole('dialog', { name: inEnglish('feesLineDiscountTitle', { category: 'Tuition' }) }),
    ).toBeInTheDocument();
    expect(
      dialog().getByText(inEnglish('feesLineStructureDiscount', { amount: formatMoney('2000.00') })),
    ).toBeInTheDocument();
    expect(
      dialog().getByText(inEnglish('feesLineDiscountMost', { amount: formatMoney('28000.00') })),
    ).toBeInTheDocument();
    const amount = () => box(/^Discount for this student/);
    expect(amount()).toHaveValue('');
    await userEvent.type(amount(), '28000.01');
    await saveChange();
    expect(dialog().getByText(inEnglish('feesProblemExceedsTotal'))).toBeInTheDocument();
    await userEvent.clear(amount());
    await userEvent.type(amount(), '28000');
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustSaved'))).toBeInTheDocument();
    expect(api.setLineDiscount).toHaveBeenCalledWith('a1', 'c1', {
      version: 4,
      discountAmount: '28000.00',
    });
  });

  it('takes a category discount off when left empty', async () => {
    const given = account();
    api.account.mockResolvedValue(
      tab({
        ...given,
        breakdown: {
          ...given.breakdown,
          lines: [{ ...given.breakdown.lines[1]!, studentDiscountAmount: '750.00' }],
        },
      }),
    );
    await startChange(editLine('Transport'));
    const amount = box(/^Discount for this student/);
    expect(amount).toHaveValue('750.00');
    await userEvent.clear(amount);
    await saveChange();
    await waitFor(() => expect(api.setLineDiscount).toHaveBeenCalled());
    expect(api.setLineDiscount.mock.calls[0]![2]).toEqual({ version: 4, discountAmount: '0.00' });
  });

  it('saves instalment amounts only once they add up to the total', async () => {
    await startChange(inEnglish('feesInstalmentsEdit'));
    const amountOf = (number: number) => box(new RegExp(`^Instalment ${number} amount`));
    const standing = (text: string) =>
      expect(dialog().getByText(text, { selector: '[role="status"]' })).toBeInTheDocument();
    const saveButton = () => dialog().getByRole('button', { name: inEnglish('feesAdjustSave') });
    standing(inEnglish('feesInstalmentsAddUp'));
    await userEvent.clear(amountOf(1));
    standing(inEnglish('feesProblemAmount'));
    // And under the field that has none.
    expect(dialog().getAllByText(inEnglish('feesProblemAmount'))).toHaveLength(2);
    await userEvent.type(amountOf(1), '10000');
    standing(inEnglish('feesInstalmentsLeft', { amount: formatMoney('7500.00') }));
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(saveButton());
    await userEvent.clear(amountOf(2));
    await userEvent.type(amountOf(2), '26000');
    standing(inEnglish('feesInstalmentsOver', { amount: formatMoney('1000.00') }));
    expect(api.setInstalments).not.toHaveBeenCalled();
    await userEvent.clear(amountOf(2));
    await userEvent.type(amountOf(2), '25000');
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustSaved'))).toBeInTheDocument();
    expect(api.setInstalments).toHaveBeenCalledWith('a1', {
      version: 4,
      instalments: [
        { instalmentNo: 1, amountDue: '10000.00' },
        { instalmentNo: 2, amountDue: '25000.00' },
      ],
    });
  });

  it('takes the additional discount off once confirmed', async () => {
    await startChange(inEnglish('feesRevert'));
    // Read again without it, so that the button that asked is gone.
    const plain = account();
    api.account.mockResolvedValue(
      tab({ ...plain, breakdown: { ...plain.breakdown, additionalConcessionAmount: '0.00' } }),
    );
    expect(dialog().getByText(inEnglish('feesRevertMessage'))).toBeInTheDocument();
    await inDialog(inEnglish('feesRevertConfirm'));
    expect(await screen.findByText(inEnglish('feesRevertSaved'))).toBeInTheDocument();
    expect(api.revertConcession).toHaveBeenCalledWith('a1', 4);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('feesRevert') })).not.toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says why a discount could not be taken off', async () => {
    api.revertConcession.mockRejectedValue(refused(422, 'WOULD_OVERPAY'));
    await startChange(inEnglish('feesRevert'));
    await inDialog(inEnglish('feesRevertConfirm'));
    expect(await dialog().findByText(inEnglish('errorFeeAccountWouldOverpay'))).toBeInTheDocument();
  });

  it('offers no revert where there is no additional discount', async () => {
    const plain = account();
    api.account.mockResolvedValue(
      tab({ ...plain, breakdown: { ...plain.breakdown, additionalConcessionAmount: '0.00' } }),
    );
    show();
    await cardOf('feesBreakdownFullTitle');
    expect(screen.getByRole('button', { name: inEnglish('feesModify') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: inEnglish('feesRevert') })).not.toBeInTheDocument();
  });

  it('shows the account a change answers when reading again fails, and sends its version next', async () => {
    const plain = account();
    api.setConcession.mockResolvedValue(
      account({
        version: 5,
        breakdown: { ...plain.breakdown, additionalConcessionAmount: '1234.00' },
      }),
    );
    await startChange();
    api.account.mockRejectedValue(ApiError.network(new Error('offline')));
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustSaved'))).toBeInTheDocument();
    await press(inEnglish('feesModify'));
    expect(discountBox()).toHaveValue('1234.00');
    await saveChange();
    await waitFor(() => expect(api.setConcession).toHaveBeenCalledTimes(2));
    expect(api.setConcession.mock.calls[1]![1]).toMatchObject({ version: 5 });
  });

  it('saves on a second try after a refusal', async () => {
    api.setConcession.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await startChange();
    await saveChange();
    await waitFor(() => expect(api.setConcession).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(dialog().getByRole('button', { name: inEnglish('feesAdjustSave') })).not.toHaveAttribute(
        'aria-busy',
      ),
    );
    await saveChange();
    expect(await screen.findByText(inEnglish('feesAdjustSaved'))).toBeInTheDocument();
    expect(api.setConcession).toHaveBeenCalledTimes(2);
  });

  it('says what each change does, and takes a note of 500 letters at the most', async () => {
    await startChange();
    expect(dialog().getByText(inEnglish('feesModifyHint'))).toBeInTheDocument();
    expect(noteBox()).toHaveAttribute('maxLength', '500');
    await inDialog(inEnglish('cancel'));
    await press(inEnglish('feesInstalmentsEdit'));
    expect(dialog().getByText(inEnglish('feesInstalmentsEditMessage'))).toBeInTheDocument();
  });

  it('drops the problem with a discount once the discount is changed', async () => {
    await startChange();
    await userEvent.clear(discountBox());
    await userEvent.type(discountBox(), '40001');
    await saveChange();
    expect(dialog().getByText(inEnglish('feesProblemExceedsTotal'))).toBeInTheDocument();
    await userEvent.type(discountBox(), '{Backspace}');
    expect(dialog().queryByText(inEnglish('feesProblemExceedsTotal'))).not.toBeInTheDocument();
    await inDialog(inEnglish('cancel'));
    await press(editLine('Tuition'));
    const amount = box(/^Discount for this student/);
    await userEvent.type(amount, '28001');
    await saveChange();
    expect(dialog().getByText(inEnglish('feesProblemExceedsTotal'))).toBeInTheDocument();
    await userEvent.type(amount, '{Backspace}');
    expect(dialog().queryByText(inEnglish('feesProblemExceedsTotal'))).not.toBeInTheDocument();
  });

  it('says a category discount the server refuses under its field', async () => {
    api.setLineDiscount.mockRejectedValue(
      refused(422, 'DISCOUNT_EXCEEDS_TOTAL', [{ field: 'discountAmount', code: 'DISCOUNT_EXCEEDS_TOTAL' }]),
    );
    await startChange(editLine('Tuition'));
    await saveChange();
    await waitFor(() =>
      expect(box(/^Discount for this student/)).toHaveAccessibleDescription(
        expect.stringContaining(inEnglish('errorFeeDiscountExceedsTotal')),
      ),
    );
  });

  it.each([
    ['feesInstalmentsEdit', 'setInstalments'],
    [undefined, 'setLineDiscount'],
  ] as const)('says why a change made with %s was refused', async (word, change) => {
    api[change].mockRejectedValue(refused(422, 'WOULD_OVERPAY'));
    await startChange(word ? inEnglish(word) : editLine('Tuition'));
    await saveChange();
    expect(await dialog().findByText(inEnglish('errorFeeAccountWouldOverpay'))).toBeInTheDocument();
  });

  it('saves no instalments while one amount is empty, even when the rest add up', async () => {
    await startChange(inEnglish('feesInstalmentsEdit'));
    await userEvent.clear(box(/^Instalment 2 amount/));
    await userEvent.clear(box(/^Instalment 1 amount/));
    await userEvent.type(box(/^Instalment 1 amount/), '35000');
    expect(dialog().getByRole('button', { name: inEnglish('feesAdjustSave') })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('says nothing of a category discount there is none of', async () => {
    await startChange(editLine('Transport'));
    expect(dialog().queryByText(/^Category discount/)).not.toBeInTheDocument();
  });

  it('asks once while a discount is being taken off', async () => {
    api.revertConcession.mockReturnValue(new Promise(() => {}));
    await startChange(inEnglish('feesRevert'));
    await inDialog(inEnglish('feesRevertConfirm'));
    const confirm = dialog().getByRole('button', { name: inEnglish('feesRevertConfirm') });
    await waitFor(() => expect(confirm).toHaveAttribute('aria-busy', 'true'));
    await userEvent.click(confirm);
    expect(api.revertConcession).toHaveBeenCalledTimes(1);
  });

  it('opens Modify Fees empty where there is no discount yet', async () => {
    const plain = account();
    api.account.mockResolvedValue(
      tab({
        ...plain,
        breakdown: { ...plain.breakdown, additionalConcessionAmount: '0.00', concessionNote: null },
      }),
    );
    await startChange();
    expect(discountBox()).toHaveValue('');
    expect(noteBox()).toHaveValue('');
    expect(newTotal()).toBe(formatMoney('40000.00'));
  });
});

/** Each row of a list of figures: what it is, with any line under it, and the figure. */
const rowsOf = (list: HTMLElement) =>
  [...list.querySelectorAll('dt')].map((term) => [term.textContent, term.nextElementSibling!.textContent]);
const listsOf = async (title: Parameters<typeof inEnglish>[0]) => [
  ...(
    await screen.findByRole('heading', { level: 2, name: inEnglish(title) })
  ).parentElement!.querySelectorAll('dl'),
];
const yearBox = () => screen.getByRole('combobox', { name: inEnglish('feesFilterYear') });
const line = (word: Parameters<typeof inEnglish>[0], amount: string) =>
  inEnglish(word, { amount: formatMoney(amount) });

describe('the figures of a student’s fees', () => {
  const unlike = () =>
    account({
      breakdown: {
        lines: [
          {
            categoryId: 'c1',
            categoryName: 'Tuition',
            baseAmount: '30000.00',
            structureDiscountAmount: '2000.00',
            studentDiscountAmount: '500.00',
            netAmount: '27500.00',
          },
          {
            categoryId: 'c2',
            categoryName: 'Transport',
            baseAmount: '12500.00',
            structureDiscountAmount: '0.00',
            studentDiscountAmount: '0.00',
            netAmount: '12500.00',
          },
        ],
        baseAmount: '42500.00',
        categoryDiscountAmount: '2500.00',
        additionalConcessionAmount: '5000.00',
        concessionNote: 'Sibling concession',
      },
    });

  it('gives every figure of the summary and the full breakdown its own place', async () => {
    api.account.mockResolvedValue(tab(unlike()));
    show();
    const [summary] = await listsOf('feesSummaryTitle');
    expect(rowsOf(summary!)).toEqual([
      [inEnglish('feesTotalPayable'), formatMoney('35000.00')],
      [inEnglish('feesPaidLabel'), formatMoney('12000.00')],
      [inEnglish('feesBalance'), formatMoney('23000.00')],
    ]);
    const [ledger, totals] = await listsOf('feesBreakdownFullTitle');
    expect(rowsOf(ledger!)).toEqual([
      [
        'Tuition' +
          [
            line('feesLineBase', '30000.00'),
            line('feesLineStructureDiscount', '2000.00'),
            line('feesLineStudentDiscount', '500.00'),
          ].join(' · '),
        formatMoney('27500.00'),
      ],
      ['Transport' + line('feesLineBase', '12500.00'), formatMoney('12500.00')],
      [
        inEnglish('feesAdditionalDiscount') + inEnglish('feesConcessionNote', { note: 'Sibling concession' }),
        formatMoney('-5000.00'),
      ],
      [inEnglish('feesTotalPayable'), formatMoney('35000.00')],
    ]);
    expect(rowsOf(totals!)).toEqual([
      [inEnglish('feesBaseFee'), formatMoney('42500.00')],
      [inEnglish('feesCategoryDiscounts'), formatMoney('2500.00')],
      [inEnglish('feesTotalPaid'), formatMoney('12000.00')],
      [inEnglish('feesBalance'), formatMoney('23000.00')],
    ]);
  });

  it('shows no additional discount as zero, not as less than nothing', async () => {
    const plain = unlike();
    api.account.mockResolvedValue(
      tab({
        ...plain,
        breakdown: { ...plain.breakdown, additionalConcessionAmount: '0.00', concessionNote: null },
      }),
    );
    show();
    const [ledger] = await listsOf('feesBreakdownFullTitle');
    expect(rowsOf(ledger!)[2]).toEqual([inEnglish('feesAdditionalDiscount'), formatMoney('0.00')]);
  });

  it('names every way of paying and where every instalment stands', async () => {
    const modes = [
      'feesModeCash',
      'feesModeBankTransfer',
      'feesModeUpi',
      'feesModeCheque',
      'feesModeOnline',
    ] as const;
    const statuses = [
      ['paid', 'feesInstalmentPaid'],
      ['partially_paid', 'feesInstalmentPartiallyPaid'],
      ['overdue', 'feesInstalmentOverdue'],
      ['due', 'feesInstalmentDueSoon'],
      ['upcoming', 'feesInstalmentUpcoming'],
    ] as const;
    api.account.mockResolvedValue(
      tab(
        account({
          receipts: modes.map((_, index) =>
            receipt({
              id: `r${index}`,
              receiptNo: `N/${index}`,
              paymentMode: (index + 1) as FeeReceipt['paymentMode'],
              amount: `${index + 1}00.00`,
              note: `Note ${index}`,
              receiptStatus: index === 1 ? 0 : 1,
            }),
          ),
          instalments: statuses.map(([status], index) => ({
            instalmentNo: index + 1,
            dueDate: '2026-06-15',
            amountDue: '7000.00',
            amountPaid: status === 'paid' ? '7000.00' : '0.00',
            status,
          })),
        }),
      ),
    );
    show();
    await cardOf('feesReceiptsTitle');
    modes.forEach((mode, index) => {
      const item = within(screen.getByRole('heading', { name: `N/${index}` }).closest('li')!);
      expect(
        item.getByText(inEnglish('feesReceiptMeta', { mode: inEnglish(mode), date: '10-06-2026' })),
      ).toBeInTheDocument();
      expect(item.getByText(formatMoney(`${index + 1}00.00`))).toBeInTheDocument();
      expect(item.getByText(inEnglish('feesReceiptNote', { note: `Note ${index}` }))).toBeInTheDocument();
      expect(item.queryByText(inEnglish('feesReceiptCancelled')) !== null).toBe(index === 1);
    });
    statuses.forEach(([, word], index) => {
      const item = within(
        screen
          .getByRole('heading', { name: inEnglish('feesInstalmentNumber', { number: index + 1 }) })
          .closest('li')!,
      );
      expect(item.getByText(inEnglish(word))).toBeInTheDocument();
      // Nothing is paid of the others, and a paid one says only that it is.
      expect(item.queryByText(/paid of/)).not.toBeInTheDocument();
    });
  });
});

describe('the reads of a student’s fees', () => {
  it('never shows one student the fees read of another', async () => {
    const client = newClient();
    const first = show(StudentFeesScreen, 'id=st1', client);
    await cardOf('feesSummaryTitle');
    first.unmount();
    students.get.mockResolvedValue({ id: 'st2', institutionId: 'i1', firstName: 'Ravi', lastName: null });
    api.account.mockReturnValue(new Promise(() => {}));
    show(StudentFeesScreen, 'id=st2', client);
    await waitFor(() => expect(api.account).toHaveBeenLastCalledWith('st2', ''));
    await act(async () => {});
    expect(screen.queryByText('UPI-8841', { exact: false })).not.toBeInTheDocument();
  });

  it('reads them again on every visit, and says over what is kept when that fails', async () => {
    const client = newClient();
    const first = show(StudentFeesScreen, 'id=st1', client);
    await cardOf('feesSummaryTitle');
    first.unmount();
    api.account.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    show(StudentFeesScreen, 'id=st1', client);
    expect(await screen.findByText(inEnglish('homeRefreshFailed'))).toBeInTheDocument();
    expect(api.account).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: 'GVS/2026-27/000001' })).toBeInTheDocument();
  });

  it('says that the fees of the student could not be found, with Try again', async () => {
    api.account.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await screen.findByText(inEnglish('errorFeeStudentNotFound'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: inEnglish('retry') })).toBeInTheDocument();
  });

  it('keeps the keyboard on the page when the fees are read on Try again', async () => {
    api.account.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await cardOf('feesSummaryTitle');
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('keeps the year picked on show while it is being read', async () => {
    show();
    await cardOf('feesSummaryTitle');
    api.account.mockReturnValue(new Promise(() => {}));
    await userEvent.selectOptions(yearBox(), 'y1');
    expect(yearBox()).toHaveValue('y1');
  });

  it('offers no year to pick when there is only one', async () => {
    api.account.mockResolvedValue({ account: account(), years: [YEARS[0]!] });
    show();
    await cardOf('feesSummaryTitle');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('asks for one link at a time, saying which', async () => {
    api.account.mockResolvedValue(
      tab(account({ receipts: [receipt(), receipt({ id: 'r2', receiptNo: 'GVS/2026-27/000002' })] })),
    );
    api.receiptLink.mockReturnValue(new Promise(() => {}));
    show();
    await cardOf('feesReceiptsTitle');
    await userEvent.click(downloadOf('GVS/2026-27/000001'));
    await waitFor(() => expect(downloadOf('GVS/2026-27/000001')).toHaveAttribute('aria-busy', 'true'));
    expect(downloadOf('GVS/2026-27/000002')).toHaveAttribute('aria-disabled', 'true');
    expect(downloadOf('GVS/2026-27/000002')).not.toHaveAttribute('aria-busy');
    await userEvent.click(downloadOf('GVS/2026-27/000002'));
    expect(api.receiptLink).toHaveBeenCalledTimes(1);
  });

  it('says nothing of one year’s download under another', async () => {
    const earlier = tab(account({ id: 'a0', academicYearId: 'y1', receipts: [] }));
    api.account.mockImplementation((_: string, year: string) =>
      Promise.resolve(year === 'y1' ? earlier : tab()),
    );
    api.receiptLink.mockRejectedValue(refused(409, 'FILE_NOT_READY'));
    show();
    await cardOf('feesSummaryTitle');
    // Both years have been read, so that going back and forth shows each at once.
    await userEvent.selectOptions(yearBox(), 'y1');
    await screen.findByText(inEnglish('feesReceiptsEmpty'));
    await userEvent.selectOptions(yearBox(), 'y2');
    await userEvent.click(await screen.findByRole('button', { name: /^Download receipt/ }));
    await screen.findByText(inEnglish('errorFeeReceiptNotReady'));
    await userEvent.selectOptions(yearBox(), 'y1');
    await screen.findByText(inEnglish('feesReceiptsEmpty'));
    expect(screen.queryByText(inEnglish('errorFeeReceiptNotReady'))).not.toBeInTheDocument();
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

  it('records a payment under its key, and cancels a receipt with its reason', async () => {
    const data = vi.fn().mockResolvedValue({});
    const fees = createFeesApi({ data } as unknown as ApiClient);
    const body = { amount: '1.00', paidDate: '2026-06-10', paymentMode: 1 as const };
    await fees.pay('a1', body, 'key-1');
    expect(data).toHaveBeenLastCalledWith('fee-accounts/a1/payments', {
      method: 'POST',
      body,
      idempotencyKey: 'key-1',
    });
    await fees.cancel('r1', 'Entered twice');
    expect(data).toHaveBeenLastCalledWith('fee-receipts/r1/cancel', {
      method: 'POST',
      body: { reason: 'Entered twice' },
    });
  });

  it('sends each change of a student’s fees to its own address', async () => {
    const data = vi.fn().mockResolvedValue({});
    const fees = createFeesApi({ data } as unknown as ApiClient);
    const concession = { version: 4, additionalConcessionAmount: '1.00' };
    await fees.setConcession('a1', concession);
    expect(data).toHaveBeenLastCalledWith('fee-accounts/a1/concession', { method: 'PUT', body: concession });
    await fees.revertConcession('a1', 4);
    expect(data).toHaveBeenLastCalledWith('fee-accounts/a1/concession', {
      method: 'DELETE',
      query: { version: 4 },
    });
    const discount = { version: 4, discountAmount: '1.00' };
    await fees.setLineDiscount('a1', 'c1', discount);
    expect(data).toHaveBeenLastCalledWith('fee-accounts/a1/lines/c1/discount', {
      method: 'PUT',
      body: discount,
    });
    const instalments = { version: 4, instalments: [{ instalmentNo: 1, amountDue: '1.00' }] };
    await fees.setInstalments('a1', instalments);
    expect(data).toHaveBeenLastCalledWith('fee-accounts/a1/instalments', {
      method: 'PUT',
      body: instalments,
    });
  });

  it('asks for a receipt’s link', async () => {
    const data = vi.fn().mockResolvedValue({ url: 'x' });
    await createFeesApi({ data } as unknown as ApiClient).receiptLink('r1');
    expect(data).toHaveBeenCalledWith('fee-receipts/r1/download');
  });
});
