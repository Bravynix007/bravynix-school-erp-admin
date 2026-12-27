import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { usageRow } from '@/test/ai-usage';
import { renderScreen } from '@/test/render';
import { AiUsagePage } from './ai-usage-page';
import type { AiUsagePage as Page } from './types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const api = vi.hoisted(() => ({ list: vi.fn(), setSettings: vi.fn() }));
vi.mock('./ai-usage-api', () => ({ aiUsageApi: api }));

const page = (items = [usageRow()], paused = false, defaultCap = 3000): Page => ({
  items,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
  platform: {
    defaultMonthlyQuestionCap: defaultCap,
    paused,
    costPerQuestionInr: '0.2328',
    costFromOwnUse: false,
  },
});
const lastQuery = () => api.list.mock.calls.at(-1)![0] as Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-14T06:00:00Z'));
  api.list.mockReset();
  api.setSettings.mockReset();
  api.list.mockResolvedValue(page());
  window.history.replaceState(null, '', '/ai-usage/');
});
afterEach(() => vi.useRealTimers());

const user = () => userEvent.setup({ advanceTimers: () => undefined });

describe('AiUsagePage', () => {
  it('lists each Institution with its use, cap, cost and state, largest use first', async () => {
    api.list.mockResolvedValue(
      page([
        usageRow(),
        usageRow({
          institutionId: 'i2',
          institutionName: 'Lotus Public School',
          societyName: 'Lotus Trust',
          monthlyQuestionCap: 1000,
          effectiveCap: 1000,
          questionsThisMonth: 850,
          capUsedPercent: 85,
        }),
        usageRow({ institutionId: 'i3', institutionName: 'Maple School', aiEnabled: false }),
        usageRow({
          institutionId: 'i4',
          institutionName: 'Cedar School',
          monthlyQuestionCap: 0,
          effectiveCap: 0,
          capUsedPercent: 100,
        }),
      ]),
    );
    renderScreen(<AiUsagePage />);
    const table = await screen.findByRole('table', { name: 'AI usage' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Sri Vidya High School');
    expect(rows[1]).toHaveTextContent('Sri Vidya Education Society');
    expect(rows[1]).toHaveTextContent('1,200');
    expect(rows[1]).toHaveTextContent('40% of 3,000 (default)');
    expect(rows[1]).toHaveTextContent('4.8M tokens in, 600.0K out');
    // ₹74.40 used, with 18% GST.
    expect(rows[1]).toHaveTextContent('₹87.79');
    expect(screen.getByRole('columnheader', { name: 'Cost incl. GST' })).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('42 today');
    // The cap of 3,000 at this school's own 20 paise a question.
    expect(rows[1]).toHaveTextContent('At most ₹708.00 a month incl. GST');
    expect(rows[1]).toHaveTextContent('On');
    expect(rows[2]).toHaveTextContent('85% of 1,000');
    expect(rows[2]).not.toHaveTextContent('(default)');
    expect(rows[2]).toHaveTextContent('Near the cap');
    // Its own cap of 1,000, not the platform default.
    expect(rows[2]).toHaveTextContent('At most ₹236.00 a month incl. GST');
    expect(rows[3]).toHaveTextContent('Off');
    expect(rows[3]).toHaveTextContent('At most ₹0.00 a month incl. GST');
    expect(rows[4]).toHaveTextContent('100% cap 0');
    expect(rows[4]).toHaveTextContent('Cap reached');
    expect(screen.getByText(/4 Institutions in December 2026/)).toBeInTheDocument();
    expect(lastQuery()).toMatchObject({ month: '', q: '', sort: 'questionsThisMonth', page: 1 });
  });

  it('says about what a question costs, and bills any number of them as it is typed', async () => {
    renderScreen(<AiUsagePage />);
    const card = await screen.findByRole('region', { name: 'What questions cost' });
    expect(card).toHaveTextContent('About ₹0.2328 a question before GST, the price of a typical question.');
    expect(card).toHaveTextContent('These are estimates, not a bill from Google.');
    expect(card).toHaveTextContent('Type a number to see what it would cost.');
    const field = within(card).getByLabelText('Number of questions');
    await user().type(field, '1,000');
    expect(field).toHaveValue('1000');
    const bill = within(card).getByRole('status');
    const lines = within(bill)
      .getAllByRole('term')
      .map((term) => `${term.textContent} = ${term.nextElementSibling?.textContent}`);
    expect(lines).toEqual([
      'Amount before GST1,000 questions × ₹0.2328 = ₹232.80',
      'GST at 18% = ₹41.90',
      'Total including GST = ₹274.70',
    ]);
    await user().clear(field);
    expect(bill).toHaveTextContent('Type a number');
  });

  it.each([
    ['1,00,00,000', '1,00,00,000 questions × ₹0.2328₹23,28,000.00'],
    ['10,000,000', '1,00,00,000 questions × ₹0.2328₹23,28,000.00'],
    ['2500.00', '2,500 questions × ₹0.2328₹582.00'],
    ['12.5', '12 questions × ₹0.2328₹2.79'],
    ['123456789', '12,34,56,789 questions × ₹0.2328'],
    ['1234567890', 'That number is too long. Use at most 9 digits.'],
  ])('prices %s as it is pasted or typed, never a shorter number', async (entered, expected) => {
    renderScreen(<AiUsagePage />);
    const card = await screen.findByRole('region', { name: 'What questions cost' });
    const field = within(card).getByLabelText('Number of questions');
    await user().click(field);
    await user().paste(entered);
    expect(within(card).getByRole('status')).toHaveTextContent(expected);
    await user().clear(field);
    await user().type(field, entered);
    expect(within(card).getByRole('status')).toHaveTextContent(expected);
  });

  it('says so when the price per question is the average of real use', async () => {
    api.list.mockResolvedValue({
      ...page(),
      platform: {
        defaultMonthlyQuestionCap: 3000,
        paused: false,
        costPerQuestionInr: '0.1500',
        costFromOwnUse: true,
      },
    });
    renderScreen(<AiUsagePage />);
    expect(await screen.findByRole('region', { name: 'What questions cost' })).toHaveTextContent(
      'About ₹0.15 a question before GST, the average of the last 90 days.',
    );
  });

  it('says so when the assistant is paused for the whole platform', async () => {
    api.list.mockResolvedValue(page([usageRow()], true));
    renderScreen(<AiUsagePage />);
    expect(await screen.findByText(/paused for the whole platform/)).toBeInTheDocument();
  });

  it('asks for an earlier month and for the most-used-cap order', async () => {
    renderScreen(<AiUsagePage />);
    await screen.findByRole('table', { name: 'AI usage' });
    await user().selectOptions(screen.getByRole('combobox', { name: 'This month' }), 'November 2026');
    await waitFor(() => expect(lastQuery()).toMatchObject({ month: '2026-11' }));
    await user().selectOptions(
      screen.getByRole('combobox', { name: 'Most questions first' }),
      'Most of the cap used',
    );
    await waitFor(() => expect(lastQuery()).toMatchObject({ month: '2026-11', sort: 'capUsedPercent' }));
    expect(window.location.search).toContain('month=2026-11');
    expect(window.location.search).toContain('by=capUsedPercent');
  });

  it('shows an empty list and a failed load in their own words', async () => {
    api.list.mockResolvedValue(page([]));
    const view = renderScreen(<AiUsagePage />);
    expect(await screen.findByText('No Institutions yet')).toBeInTheDocument();
    view.unmount();

    api.list.mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'No', 'r1'));
    renderScreen(<AiUsagePage />);
    expect(await screen.findByText(/don.t have access|access/i)).toBeInTheDocument();
  });

  it('goes back to the first page when the month or the order changes', async () => {
    window.history.replaceState(null, '', '/ai-usage/?page=2');
    renderScreen(<AiUsagePage />);
    await screen.findByRole('table', { name: 'AI usage' });
    expect(lastQuery()).toMatchObject({ page: 2 });
    await user().selectOptions(screen.getByRole('combobox', { name: 'This month' }), 'November 2026');
    await waitFor(() => expect(lastQuery()).toMatchObject({ month: '2026-11', page: 1 }));
  });

  it('goes back to the first page when the order changes', async () => {
    window.history.replaceState(null, '', '/ai-usage/?page=2');
    renderScreen(<AiUsagePage />);
    await screen.findByRole('table', { name: 'AI usage' });
    expect(lastQuery()).toMatchObject({ page: 2 });
    await user().selectOptions(
      screen.getByRole('combobox', { name: 'Most questions first' }),
      'Most of the cap used',
    );
    await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'capUsedPercent', page: 1 }));
  });

  it('says no Institutions match when a filter leaves none', async () => {
    api.list.mockResolvedValue(page([]));
    window.history.replaceState(null, '', '/ai-usage/?month=2026-11');
    renderScreen(<AiUsagePage />);
    expect(await screen.findByText('No Institutions match')).toBeInTheDocument();
  });

  describe('settings dialog', () => {
    const open = async () => {
      renderScreen(<AiUsagePage />);
      await user().click(await screen.findByRole('button', { name: /Sri Vidya High School/ }));
      return screen.findByRole('dialog', { name: 'AI settings for Sri Vidya High School' });
    };

    it('saves a new cap with the version it read, and closes with a toast', async () => {
      api.setSettings.mockResolvedValue(usageRow({ version: 4, monthlyQuestionCap: 1500 }));
      const dialog = await open();
      expect(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ })).toBeChecked();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default \(3,000/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1500');
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(api.setSettings).toHaveBeenCalledWith('i1', { version: 3, monthlyQuestionCap: 1500 }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(await screen.findByText('Saved the AI settings of Sri Vidya High School')).toBeInTheDocument();
    });

    it('shows the most the cap being typed can cost, and nothing once the assistant is off', async () => {
      const dialog = await open();
      expect(dialog).toHaveTextContent(
        'At most about ₹708.00 a month including GST for 3,000 questions: ₹600.00 plus ₹108.00 GST at 18%. An estimate at the average of the last 90 days.',
      );
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      expect(dialog).not.toHaveTextContent('At most about');
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1500');
      expect(dialog).toHaveTextContent(
        'At most about ₹354.00 a month including GST for 1,500 questions: ₹300.00 plus ₹54.00 GST',
      );
      await user().click(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ }));
      expect(dialog).not.toHaveTextContent('At most about');
    });

    it('switches the assistant off without touching the cap', async () => {
      api.setSettings.mockResolvedValue(usageRow({ version: 4, aiEnabled: false }));
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ }));
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(api.setSettings).toHaveBeenCalledWith('i1', { version: 3, aiEnabled: false }),
      );
    });

    it('asks for a cap before sending, and refuses one over a million', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText('Enter the number of questions a month.')).toBeInTheDocument();
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1000001');
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText(/Use at most 10,00,000/)).toBeInTheDocument();
      expect(api.setSettings).not.toHaveBeenCalled();
    });

    it('prices no cap that is over the limit', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      const field = within(dialog).getByLabelText(/Questions a month/);
      await user().type(field, '1000000');
      expect(dialog).toHaveTextContent('for 10,00,000 questions');
      await user().type(field, '0');
      expect(dialog).not.toHaveTextContent('At most about');
    });

    it('never reads a decimal point away: 2500.00 is 2500, and a part question is refused', async () => {
      api.setSettings.mockResolvedValue(usageRow({ version: 4, monthlyQuestionCap: 2500 }));
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      const field = within(dialog).getByLabelText(/Questions a month/);
      await user().type(field, '12.5');
      expect(dialog).not.toHaveTextContent('At most about');
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText('Enter a whole number of questions.')).toBeInTheDocument();
      expect(api.setSettings).not.toHaveBeenCalled();
      await user().clear(field);
      await user().click(field);
      await user().paste('2,500.00');
      expect(dialog).toHaveTextContent('for 2,500 questions');
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(api.setSettings).toHaveBeenCalledWith('i1', { version: 3, monthlyQuestionCap: 2500 }),
      );
    });

    it('closes without a call when nothing changed', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(api.setSettings).not.toHaveBeenCalled();
    });

    it('warns that a cap below this month’s use stops the assistant now', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '100');
      expect(
        within(dialog).getByText(/has asked 1,200 questions this month, so this cap stops the assistant/),
      ).toBeInTheDocument();
    });

    it('warns at a cap equal to this month’s use too, which already stops the assistant', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1201');
      expect(within(dialog).queryByText(/so this cap/)).not.toBeInTheDocument();
      await user().clear(within(dialog).getByLabelText(/Questions a month/));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1200');
      expect(within(dialog).getByText(/so this cap/)).toBeInTheDocument();
    });

    it('does not warn for an earlier month, whose use is not what the cap is measured against', async () => {
      window.history.replaceState(null, '', '/ai-usage/?month=2026-11');
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '100');
      expect(within(dialog).queryByText(/so this cap/)).not.toBeInTheDocument();
    });

    it('does not warn while the switch is off, since the assistant is stopped already', async () => {
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ }));
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '100');
      expect(within(dialog).queryByText(/so this cap/)).not.toBeInTheDocument();
    });

    it('warns when the platform default is below this month’s use and the default is chosen', async () => {
      api.list.mockResolvedValue(
        page([usageRow({ monthlyQuestionCap: 5000, effectiveCap: 5000 })], false, 1000),
      );
      const dialog = await open();
      expect(within(dialog).queryByText(/so this cap/)).not.toBeInTheDocument();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default \(1,000/ }));
      expect(within(dialog).getByText(/so this cap/)).toBeInTheDocument();
    });

    it('warns at once when the Institution uses the platform default and the default is below this month’s use', async () => {
      api.list.mockResolvedValue(page([usageRow()], false, 1000));
      const dialog = await open();
      expect(within(dialog).getByText(/so this cap/)).toBeInTheDocument();
    });

    it('reads the list again after a save, so the row shows the new cap', async () => {
      api.setSettings.mockResolvedValue(usageRow({ version: 4, monthlyQuestionCap: 1500 }));
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /Use the platform default/ }));
      await user().type(within(dialog).getByLabelText(/Questions a month/), '1500');
      const reads = api.list.mock.calls.length;
      api.list.mockResolvedValue(
        page([usageRow({ version: 4, monthlyQuestionCap: 1500, effectiveCap: 1500, capUsedPercent: 80 })]),
      );
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(api.list.mock.calls.length).toBeGreaterThan(reads));
      expect(await screen.findByText('80% of 1,500')).toBeInTheDocument();
    });

    it('offers Reload after a version conflict, and starts again from the latest settings', async () => {
      api.setSettings.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'x', 'r2'));
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ }));
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText(/Someone changed this record/)).toBeInTheDocument();

      api.list.mockResolvedValue(
        page([usageRow({ version: 4, monthlyQuestionCap: 800, effectiveCap: 800 })]),
      );
      await user().click(within(dialog).getByRole('button', { name: 'Reload' }));
      const fresh = await screen.findByLabelText(/Questions a month/);
      expect(fresh).toHaveValue('800');
      expect(screen.queryByText(/Someone changed this record/)).not.toBeInTheDocument();
    });

    it('says an Institution that is no longer active cannot be changed', async () => {
      api.setSettings.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'r3'));
      const dialog = await open();
      await user().click(within(dialog).getByRole('checkbox', { name: /AI assistant is on/ }));
      await user().click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText(/no longer active/)).toBeInTheDocument();
    });
  });
});
