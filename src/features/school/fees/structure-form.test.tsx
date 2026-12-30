import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type * as MeModule from '@/lib/auth/me';
import { formatMoney } from '@/lib/format/money';
import { inEnglish, WordsProvider } from '@/words/words';
import { StructureAddScreen } from './structure-add-screen';
import { StructureEditScreen } from './structure-edit-screen';
import type { FeeStructure } from './types';

const api = vi.hoisted(() => ({
  structure: vi.fn(),
  add: vi.fn(),
  change: vi.fn(),
}));
vi.mock('./fees-api', async (original) => ({ ...(await original<object>()), feesApi: api }));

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

const stored: FeeStructure = {
  id: 'fs1',
  institutionId: 'i1',
  academicYearId: 'y1',
  classId: 'c5',
  sectionId: 's5a',
  applyTo: 2,
  totalAmount: '40000.00',
  categories: [
    { id: 'cat1', categoryName: 'Tuition', amount: '40000.00', discountAmount: '0.00', displayOrder: 1 },
  ],
  instalments: [{ instalmentNo: 1, dueDate: '2026-07-01' }],
  version: 3,
};

const refused = (
  status: number,
  code: string,
  fields: { field: string; code: string }[] = [],
  details: Record<string, unknown> = {},
) =>
  new ApiError(
    status,
    code,
    'refused',
    'req-1',
    fields.map((one) => ({ ...one, message: 'server words' })),
    details,
  );

beforeEach(() => {
  vi.resetAllMocks();
  years.list.mockResolvedValue([
    { id: 'y1', name: '2026-2027', startDate: '2026-06-01', endDate: '2027-03-31', isCurrent: true },
  ]);
  classes.list.mockResolvedValue([{ id: 'c5', displayName: 'Class 5', sectionCount: 1 }]);
  sections.list.mockResolvedValue([{ id: 's5a', displayName: 'A' }]);
  api.structure.mockResolvedValue(stored);
  api.add.mockResolvedValue(stored);
  api.change.mockResolvedValue(stored);
});

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });

function show(screenOf: 'new' | 'edit', address: string, client = newClient()) {
  window.history.replaceState(null, '', `/school/fees/${screenOf}?${address}`);
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>{screenOf === 'new' ? <StructureAddScreen /> : <StructureEditScreen />}</WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const add = async (address = 'class=c5&institution=i1') => {
  show('new', address);
  await screen.findByRole('button', { name: inEnglish('formSave') });
};
const edit = async () => {
  show('edit', 'class=c5&id=fs1&institution=i1');
  await screen.findByRole('button', { name: inEnglish('formSave') });
};

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const save = () => press(inEnglish('formSave'));
const rowOf = (number: number) =>
  within(screen.getByRole('group', { name: inEnglish('feesFormCategoryTitle', { number }) }));
// The label of a required field ends with "Required".
const nameOf = (number: number) =>
  rowOf(number).getByRole('textbox', { name: new RegExp(`^${inEnglish('feesFormCategoryName')}`) });
const amountOf = (number: number) => rowOf(number).getByRole('textbox', { name: /^Amount/ });
const discountOf = (number: number) => rowOf(number).getByRole('textbox', { name: /^Discount/ });
const dueDate = (number: number) =>
  document.querySelector<HTMLInputElement>(`input[name="instalments[${number - 1}].dueDate"]`)!;
const setDate = (number: number, value: string) => fireEvent.change(dueDate(number), { target: { value } });

async function fill() {
  await userEvent.type(nameOf(1), ' Tuition ');
  await userEvent.type(amountOf(1), '40000');
  setDate(1, '2026-07-01');
}

describe('Add Fees', () => {
  it('starts on the class the list was narrowed to and the current year', async () => {
    await add();
    expect(screen.getByRole('combobox', { name: /^Academic year/ })).toHaveValue('y1');
    expect(screen.getByRole('combobox', { name: /^Class/ })).toHaveValue('c5');
    expect(screen.getByRole('radio', { name: inEnglish('feesAppliesToClass') })).toBeChecked();
  });

  it('saves the structure and goes back to the list as it was', async () => {
    await add();
    await fill();
    await userEvent.type(discountOf(1), '1500.5');
    expect(screen.getByText(formatMoney('38499.50'))).toBeInTheDocument();
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.add).toHaveBeenCalledWith({
      institutionId: 'i1',
      academicYearId: 'y1',
      classId: 'c5',
      applyTo: 1,
      categories: [
        { categoryName: 'Tuition', amount: '40000.00', discountAmount: '1500.50', displayOrder: 1 },
      ],
      instalments: [{ instalmentNo: 1, dueDate: '2026-07-01' }],
    });
    expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/school\/fees\/?\?class=c5$/));
    expect(screen.getByText(inEnglish('feesAdded'))).toBeInTheDocument();
  });

  it('asks for a section when the fees are one section’s', async () => {
    await add();
    await fill();
    await userEvent.click(screen.getByRole('radio', { name: inEnglish('feesAppliesToSection') }));
    await save();
    expect(screen.getByText(inEnglish('feesProblemSection'))).toBeInTheDocument();
    expect(api.add).not.toHaveBeenCalled();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /^Section/ }), 's5a');
    await save();
    await waitFor(() =>
      expect(api.add).toHaveBeenCalledWith(expect.objectContaining({ applyTo: 2, sectionId: 's5a' })),
    );
  });

  it('says what is missing before anything is sent', async () => {
    await add('institution=i1');
    await save();
    for (const word of [
      'feesProblemClass',
      'feesProblemName',
      'feesProblemAmount',
      'feesProblemDate',
    ] as const) {
      expect(screen.getByText(inEnglish(word))).toBeInTheDocument();
    }
    expect(api.add).not.toHaveBeenCalled();
  });

  it('refuses a repeated name, a discount over its amount and dates out of order or outside the year', async () => {
    await add();
    await fill();
    await press(inEnglish('feesFormAddCategory'));
    expect(nameOf(2)).toHaveFocus();
    await userEvent.type(nameOf(2), 'tuition');
    await userEvent.type(amountOf(2), '100');
    await userEvent.type(discountOf(2), '101');
    await press(inEnglish('feesFormInstalmentMore'));
    await press(inEnglish('feesFormInstalmentMore'));
    setDate(2, '2026-07-01');
    setDate(3, '2027-04-01');
    await save();
    expect(screen.getByText(inEnglish('feesProblemDuplicate'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesProblemDiscount'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesProblemNotAscending'))).toBeInTheDocument();
    expect(screen.getByText(inEnglish('feesProblemOutsideYear'))).toBeInTheDocument();
    expect(api.add).not.toHaveBeenCalled();
  });

  it('keeps each problem with its own category when one before it is removed', async () => {
    await add();
    await fill();
    await press(inEnglish('feesFormAddCategory'));
    await save();
    expect(rowOf(2).getByText(inEnglish('feesProblemName'))).toBeInTheDocument();
    await press(inEnglish('feesFormRemoveCategory', { number: 1 }));
    expect(rowOf(1).getByText(inEnglish('feesProblemName'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: inEnglish('feesFormAddCategory') })).toHaveFocus();
  });

  it('never goes under one instalment or over twelve', async () => {
    await add();
    await press(inEnglish('feesFormInstalmentFewer'));
    expect(dueDate(1)).toBeInTheDocument();
    for (let press_ = 0; press_ < 13; press_++) {
      await press(inEnglish('feesFormInstalmentMore'));
    }
    expect(dueDate(12)).toBeInTheDocument();
    expect(dueDate(13)).toBeNull();
  });

  it('says the server’s refusal of a field in the app’s words', async () => {
    api.add.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [{ field: 'categories[0].amount', code: 'OUT_OF_RANGE' }]),
    );
    await add();
    await fill();
    await save();
    expect(await screen.findByText(inEnglish('feesProblemAmount'))).toBeInTheDocument();
    expect(screen.queryByText('server words')).not.toBeInTheDocument();
  });

  it('says that the class already has a structure', async () => {
    api.add.mockRejectedValue(refused(409, 'FEE_STRUCTURE_EXISTS'));
    await add();
    await fill();
    await save();
    expect(await screen.findByText(inEnglish('errorFeeStructureExists'))).toBeInTheDocument();
  });

  it('sends one save for a double press', async () => {
    api.add.mockReturnValue(new Promise(() => {}));
    await add();
    await fill();
    const button = screen.getByRole('button', { name: inEnglish('formSave') });
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(api.add).toHaveBeenCalled());
    expect(api.add).toHaveBeenCalledTimes(1);
  });
});

describe('Add Fees, at its edges', () => {
  const classBox = () => screen.getByRole('combobox', { name: /^Class/ });
  const sectionBox = () => screen.getByRole('combobox', { name: /^Section/ });
  const yearBox = () => screen.getByRole('combobox', { name: /^Academic year/ });

  it('takes the first and the last day of the year, and a discount of the whole amount', async () => {
    await add();
    await fill();
    await userEvent.type(discountOf(1), '40000');
    await press(inEnglish('feesFormInstalmentMore'));
    setDate(1, '2026-06-01');
    setDate(2, '2027-03-31');
    await save();
    await waitFor(() => expect(api.add).toHaveBeenCalled());
    expect(api.add.mock.calls[0]![0]).toMatchObject({
      categories: [expect.objectContaining({ discountAmount: '40000.00' })],
      instalments: [
        { instalmentNo: 1, dueDate: '2026-06-01' },
        { instalmentNo: 2, dueDate: '2027-03-31' },
      ],
    });
  });

  it('takes no more than ten digits of rupees', async () => {
    await add();
    await userEvent.type(amountOf(1), '12345678901.50');
    expect(amountOf(1)).toHaveValue('1234567890.50');
  });

  it('says a date typed in part, and sends nothing', async () => {
    await add();
    await fill();
    // The browser gives no value for one, and says so in its validity.
    Object.defineProperty(dueDate(1), 'validity', { value: { badInput: true }, configurable: true });
    await save();
    expect(screen.getByText(inEnglish('webDateIncomplete'))).toBeInTheDocument();
    expect(api.add).not.toHaveBeenCalled();
  });

  it('saves on a second try after a refusal', async () => {
    api.add.mockRejectedValueOnce(refused(409, 'FEE_STRUCTURE_EXISTS'));
    await add();
    await fill();
    await save();
    await screen.findByText(inEnglish('errorFeeStructureExists'));
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.add).toHaveBeenCalledTimes(2);
  });

  it('starts on the year and section of the list, and lets a section go with its class', async () => {
    years.list.mockResolvedValue([
      { id: 'y2', name: '2027-2028', startDate: '2027-06-01', endDate: '2028-03-31', isCurrent: false },
      { id: 'y1', name: '2026-2027', startDate: '2026-06-01', endDate: '2027-03-31', isCurrent: true },
    ]);
    classes.list.mockResolvedValue([
      { id: 'c5', displayName: 'Class 5', sectionCount: 1 },
      { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
    ]);
    sections.list.mockImplementation((classId: string) =>
      Promise.resolve([{ id: `s${classId}`, displayName: 'A' }]),
    );
    await add('class=c5&section=sc5&year=y2&institution=i1');
    expect(yearBox()).toHaveValue('y2');
    expect(screen.getByRole('radio', { name: inEnglish('feesAppliesToSection') })).toBeChecked();
    expect(sectionBox()).toHaveValue('sc5');
    expect(within(sectionBox()).queryByRole('option', { name: 'Class 6 · A' })).not.toBeInTheDocument();
    await userEvent.selectOptions(classBox(), 'c6');
    expect(sectionBox()).toHaveValue('');
  });

  // Pinned here, not read from the table under test.
  it.each([
    ['FEE_STRUCTURE_EXISTS', 'errorFeeStructureExists'],
    ['DUPLICATE_CATEGORY', 'errorFeeDuplicateCategory'],
    ['FEE_STRUCTURE_IN_USE', 'errorFeeStructureInUse'],
    ['SECTION_NOT_IN_CLASS', 'errorSectionNotInClass'],
    ['INSTALMENT_DATE_OUTSIDE_YEAR', 'errorFeeInstalmentOutsideYear'],
    ['INSTALMENT_DATES_NOT_ASCENDING', 'errorFeeInstalmentsNotAscending'],
    ['WOULD_OVERPAY', 'errorFeeWouldOverpay'],
    ['REFERENCE_INACTIVE', 'errorReferenceInactive'],
    ['CURRENT_YEAR_REQUIRED', 'errorCurrentYearRequired'],
    ['NOT_FOUND', 'errorFeeNotFound'],
  ] as const)('says %s in the app’s words', async (code, word) => {
    api.add.mockRejectedValue(refused(422, code));
    await add();
    await fill();
    await save();
    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
  });

  it.each([
    ['academicYearId', 'REFERENCE_INACTIVE', 'errorReferenceInactive'],
    ['classId', 'REFERENCE_INACTIVE', 'errorReferenceInactive'],
    ['sectionId', 'SECTION_NOT_IN_CLASS', 'errorSectionNotInClass'],
  ] as const)('says a choice closed meanwhile under %s, in the app’s words', async (field, code, word) => {
    api.add.mockRejectedValue(refused(422, code, [{ field, code }]));
    await add('class=c5&section=s5a&institution=i1');
    await fill();
    await save();
    expect(await screen.findByText(inEnglish(word))).toBeInTheDocument();
    expect(screen.queryByText('server words')).not.toBeInTheDocument();
  });

  it('reads the choices again after one is gone, and offers it no longer', async () => {
    api.add.mockRejectedValue(refused(404, 'NOT_FOUND'));
    await add();
    await fill();
    classes.list.mockResolvedValue([{ id: 'c6', displayName: 'Class 6', sectionCount: 1 }]);
    await save();
    await waitFor(() => expect(classBox()).toHaveValue(''));
    expect(within(classBox()).queryByRole('option', { name: 'Class 5' })).not.toBeInTheDocument();
    expect(years.list).toHaveBeenCalledTimes(2);
    // And it has to be chosen again before anything more is sent.
    await save();
    expect(screen.getByText(inEnglish('feesProblemClass'))).toBeInTheDocument();
    expect(api.add).toHaveBeenCalledTimes(1);
  });

  it('keeps the keyboard on the page when the choices are read on Try again', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('new', 'institution=i1');
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await screen.findByRole('button', { name: inEnglish('formSave') });
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });
});

describe('Edit Fees', () => {
  it('never shows one structure’s figures for another, not even when that one cannot be read', async () => {
    const client = newClient();
    const first = show('edit', 'institution=i1&id=fs1', client);
    await waitFor(() => expect(nameOf(1)).toHaveValue('Tuition'));
    first.unmount();
    api.structure.mockRejectedValue(refused(500, 'INTERNAL_ERROR'));
    show('edit', 'institution=i1&id=fs2', client);
    expect(await screen.findByRole('button', { name: inEnglish('retry') })).toBeInTheDocument();
    expect(api.structure).toHaveBeenLastCalledWith('fs2');
    expect(screen.queryByDisplayValue('Tuition')).not.toBeInTheDocument();
  });

  it('keeps the keyboard on the page when the choices are read on Try again', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show('edit', 'institution=i1&id=fs1');
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await screen.findByRole('button', { name: inEnglish('formSave') });
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('says whose fees these are, which cannot change', async () => {
    await edit();
    expect(screen.getByText(inEnglish('feesFormScopeNote'))).toBeInTheDocument();
    expect(screen.getByText('2026-2027 · Class 5 · A')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(nameOf(1)).toHaveValue('Tuition');
    expect(discountOf(1)).toHaveValue('');
    expect(dueDate(1)).toHaveValue('2026-07-01');
  });

  it('sends both lists whole with the version that was read', async () => {
    await edit();
    await userEvent.clear(amountOf(1));
    await userEvent.type(amountOf(1), '41000');
    await save();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.change).toHaveBeenCalledWith('fs1', {
      version: 3,
      categories: [
        {
          id: 'cat1',
          categoryName: 'Tuition',
          amount: '41000.00',
          discountAmount: '0.00',
          displayOrder: 1,
        },
      ],
      instalments: [{ instalmentNo: 1, dueDate: '2026-07-01' }],
    });
    expect(screen.getByText(inEnglish('feesUpdated'))).toBeInTheDocument();
  });

  it('asks before recalculating students who have paid, and saves once told to', async () => {
    api.change.mockRejectedValueOnce(refused(409, 'CONFIRMATION_REQUIRED', [], { paidAccountCount: 4 }));
    await edit();
    await save();
    const dialog = await screen.findByRole('dialog', { name: inEnglish('feesConfirmPaidTitle') });
    expect(within(dialog).getByText(inEnglish('feesConfirmPaidMessage', { count: 4 }))).toBeInTheDocument();
    // The question is all there is to say of that refusal.
    expect(screen.queryByText('refused')).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: inEnglish('feesConfirmPaidSave') }));
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(api.change).toHaveBeenLastCalledWith(
      'fs1',
      expect.objectContaining({ confirmAffectsPaidAccounts: true }),
    );
  });

  it('saves nothing more when the question is cancelled, and asks again at the next save', async () => {
    // Each answer is a refusal of its own, as from the server.
    api.change.mockImplementation(() =>
      Promise.reject(refused(409, 'CONFIRMATION_REQUIRED', [], { paidAccountCount: 1 })),
    );
    await edit();
    await save();
    const dialog = await screen.findByRole('dialog', { name: inEnglish('feesConfirmPaidTitle') });
    await userEvent.click(within(dialog).getByRole('button', { name: inEnglish('cancel') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.change).toHaveBeenCalledTimes(1);
    await save();
    expect(
      await screen.findByRole('dialog', { name: inEnglish('feesConfirmPaidTitle') }),
    ).toBeInTheDocument();
  });

  it('sends the version the form started from, whatever has been read since', async () => {
    api.change.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    await edit();
    api.structure.mockResolvedValue({ ...stored, version: 4 });
    await save();
    await waitFor(() => expect(api.structure).toHaveBeenCalledTimes(2));
    await save();
    await waitFor(() => expect(api.change).toHaveBeenCalledTimes(2));
    expect(api.change.mock.calls[1]![1]).toMatchObject({ version: 3 });
  });

  it('leads back to the list without the structure it was of', async () => {
    show('edit', 'institution=i1&id=fs1&class=c5');
    await screen.findByRole('button', { name: inEnglish('formSave') });
    const back = screen.getByRole('link', { name: inEnglish('cancel') });
    expect(back).toHaveAttribute('href', '/school/fees?class=c5');
  });

  it('reads the structure again when someone else saved first', async () => {
    api.change.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    await edit();
    await save();
    const reload = await screen.findByRole('button', { name: inEnglish('institutionReload') });
    api.structure.mockResolvedValue({
      ...stored,
      version: 4,
      categories: [{ ...stored.categories[0]!, categoryName: 'Tuition and lab' }],
    });
    await userEvent.click(reload);
    await waitFor(() => expect(nameOf(1)).toHaveValue('Tuition and lab'));
    // What is saved next goes with the version just read.
    api.change.mockResolvedValue(stored);
    await save();
    await waitFor(() =>
      expect(api.change).toHaveBeenLastCalledWith('fs1', expect.objectContaining({ version: 4 })),
    );
  });
});
