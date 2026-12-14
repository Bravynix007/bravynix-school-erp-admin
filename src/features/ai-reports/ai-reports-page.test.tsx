import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as SocietiesApiModule from '@/features/societies/societies-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { chat, detail, report } from '@/test/ai-reports';
import { renderScreen } from '@/test/render';
import { summary } from '@/test/societies';
import { AiReportsPage } from './ai-reports-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), changeStatus: vi.fn() }));
vi.mock('./ai-reports-api', () => ({ aiReportsApi: api }));
const societies = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/societies/societies-api', async (original) => ({
  ...(await original<typeof SocietiesApiModule>()),
  societiesApi: societies,
}));

const page = (items = [report()], nextCursor: string | null = null) => ({ items, nextCursor });
const lastQuery = () => api.list.mock.calls.at(-1)![0] as Record<string, unknown>;

beforeEach(() => {
  for (const fn of [api.list, api.get, api.changeStatus, societies.list]) fn.mockReset();
  api.list.mockResolvedValue(page());
  api.get.mockResolvedValue(detail());
  societies.list.mockResolvedValue({
    items: [summary(), summary({ id: 's2', name: 'Lotus Trust', code: 'LT' })],
    meta: { page: 1, limit: 100, totalItems: 2, totalPages: 1 },
  });
  window.history.replaceState(null, '', '/ai-reports/');
});

describe('AiReportsPage', () => {
  it('lists each report with its Institution, Society, reason and status', async () => {
    api.list.mockResolvedValue(
      page([
        report(),
        report({
          id: 'r2',
          reason: 3,
          reportStatus: 2,
          institution: { id: 'i2', name: 'Lotus Public School' },
        }),
        report({ id: 'r3', reason: 2, reportStatus: 3 }),
      ]),
    );
    renderScreen(<AiReportsPage />);
    const table = await screen.findByRole('table', { name: 'AI reports' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Sri Vidya High School');
    expect(rows[1]).toHaveTextContent('Sri Vidya Educational Society');
    expect(rows[1]).toHaveTextContent('Wrong answer');
    expect(rows[1]).toHaveTextContent('New');
    expect(rows[2]).toHaveTextContent('Lotus Public School');
    expect(rows[2]).toHaveTextContent('Other');
    expect(rows[2]).toHaveTextContent('In review');
    expect(rows[3]).toHaveTextContent('Suspicious or unsafe');
    expect(rows[3]).toHaveTextContent('Resolved');
    expect(screen.getByText('3 reports')).toBeInTheDocument();
    // The API has no search for reports, so the page offers none.
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('narrows to a status and a Society, and keeps them in the URL', async () => {
    renderScreen(<AiReportsPage />);
    await screen.findByRole('table', { name: 'AI reports' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'In review');
    await waitFor(() => expect(lastQuery()).toMatchObject({ reportStatus: 2, limit: 25 }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Society' }), 'Lotus Trust');
    await waitFor(() => expect(lastQuery()).toMatchObject({ reportStatus: 2, societyId: 's2' }));
    expect(window.location.search).toContain('status=2');
    expect(window.location.search).toContain('society=s2');
  });

  it('loads more with the cursor it was given', async () => {
    api.list
      .mockResolvedValueOnce(page([report()], 'c2'))
      .mockResolvedValueOnce(page([report({ id: 'r2' })]));
    renderScreen(<AiReportsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(expect.anything(), 'c2'));
    expect(await screen.findByText('That is every report for these filters.')).toBeInTheDocument();
  });

  it('says so when there is no report, and when a filter leaves none', async () => {
    api.list.mockResolvedValue(page([]));
    const view = renderScreen(<AiReportsPage />);
    expect(await screen.findByText('No reports yet')).toBeInTheDocument();
    view.unmount();
    window.history.replaceState(null, '', '/ai-reports/?status=3');
    renderScreen(<AiReportsPage />);
    expect(await screen.findByText('No reports match')).toBeInTheDocument();
  });

  it('shows a refused read as access denied', async () => {
    api.list.mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'No', 'r1'));
    renderScreen(<AiReportsPage />);
    expect(await screen.findByText(/access/i)).toBeInTheDocument();
  });

  describe('the report sheet', () => {
    const open = async (id = 'r1') => {
      window.history.replaceState(null, '', `/ai-reports/?report=${id}`);
      renderScreen(<AiReportsPage />);
      return screen.findByRole('dialog', { name: 'Report from Sri Vidya High School' });
    };

    it('shows who reported what, with the chat copy and the reported answer marked', async () => {
      api.get.mockResolvedValue(detail({ reason: 3, comment: 'It lied to my child' }));
      const sheet = await open();
      expect(await within(sheet).findByText('Meera Iyer')).toBeInTheDocument();
      expect(within(sheet).getByText('It lied to my child')).toBeInTheDocument();
      expect(within(sheet).getByRole('link', { name: 'Sri Vidya Educational Society' })).toBeInTheDocument();
      const lines = within(within(sheet).getByRole('region', { name: 'Chat copy' })).getAllByRole('listitem');
      expect(lines).toHaveLength(2);
      expect(lines[0]).toHaveTextContent('Parent');
      expect(lines[0]).toHaveTextContent('What is the capital of France?');
      expect(lines[1]).toHaveTextContent('AI');
      expect(lines[1]).toHaveTextContent('Reported answer');
      expect(api.get).toHaveBeenCalledWith('r1');
    });

    it('shows chat text as text, never as markup', async () => {
      const hostile = '<img src=x onerror=alert(1)> **bold**';
      api.get.mockResolvedValue(detail({ chatCopy: [{ ...chat()[0]!, content: hostile }, chat()[1]!] }));
      const sheet = await open();
      expect(await within(sheet).findByText(hostile)).toBeInTheDocument();
      expect(sheet.querySelector('img')).toBeNull();
    });

    it('starts the review of a New report, which then reads In review', async () => {
      api.changeStatus.mockResolvedValue(
        detail({
          reportStatus: 2,
          version: 2,
          statusChangedBy: { id: 'p1', displayName: 'A. Rao' },
          statusChangedAt: '2026-12-14T07:00:00.000Z',
        }),
      );
      const sheet = await open();
      await userEvent.click(await within(sheet).findByRole('button', { name: 'Start review' }));
      await userEvent.click(
        within(await screen.findByRole('dialog', { name: 'Start the review?' })).getByRole('button', {
          name: 'Start review',
        }),
      );
      await waitFor(() =>
        expect(api.changeStatus).toHaveBeenCalledWith('r1', { version: 1, reportStatus: 2 }),
      );
      await waitFor(() =>
        expect(within(sheet).queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument(),
      );
      expect(within(sheet).getByText(/In review since/)).toHaveTextContent('A. Rao');
    });

    it('resolves with a note, after saying the chat will be deleted', async () => {
      api.changeStatus.mockResolvedValue(
        detail({
          reportStatus: 3,
          version: 2,
          chatCopy: null,
          reportedAnswer: null,
          resolutionNote: 'Prompt fixed',
          statusChangedBy: { id: 'p1', displayName: 'A. Rao' },
          statusChangedAt: '2026-12-14T07:00:00.000Z',
          chatPurgedAt: '2026-12-14T07:00:00.000Z',
        }),
      );
      const sheet = await open();
      await userEvent.click(await within(sheet).findByRole('button', { name: 'Resolve' }));
      const dialog = await screen.findByRole('dialog', { name: 'Resolve this report' });
      expect(within(dialog).getByText(/deleted for good/)).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));
      expect(await within(dialog).findByText('Write what was done about this report.')).toBeInTheDocument();
      expect(api.changeStatus).not.toHaveBeenCalled();
      await userEvent.type(within(dialog).getByLabelText(/Resolution note/), 'Prompt fixed');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));
      await waitFor(() =>
        expect(api.changeStatus).toHaveBeenCalledWith('r1', {
          version: 1,
          reportStatus: 3,
          resolutionNote: 'Prompt fixed',
        }),
      );
      const resolution = await within(sheet).findByRole('region', { name: 'Resolution' });
      expect(resolution).toHaveTextContent('Prompt fixed');
      expect(resolution).toHaveTextContent('A. Rao');
      expect(resolution).toHaveTextContent('deleted when the report was resolved');
      expect(within(sheet).queryByRole('region', { name: 'Chat copy' })).not.toBeInTheDocument();
      expect(within(sheet).queryByRole('button', { name: 'Resolve' })).not.toBeInTheDocument();
    });

    it('offers only Resolve for a report in review, and nothing for a resolved one', async () => {
      api.get.mockResolvedValue(detail({ reportStatus: 2, version: 2 }));
      const view = renderScreenFor('r1');
      const sheet = await screen.findByRole('dialog', { name: 'Report from Sri Vidya High School' });
      expect(await within(sheet).findByRole('button', { name: 'Resolve' })).toBeInTheDocument();
      expect(within(sheet).queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument();
      view.unmount();

      api.get.mockResolvedValue(
        detail({ reportStatus: 3, chatCopy: null, reportedAnswer: null, resolutionNote: 'Done' }),
      );
      renderScreenFor('r1');
      const resolved = await screen.findByRole('dialog', { name: 'Report from Sri Vidya High School' });
      await within(resolved).findByRole('region', { name: 'Resolution' });
      expect(
        within(resolved).queryByRole('button', { name: /Resolve|Start review/ }),
      ).not.toBeInTheDocument();
    });

    it('offers Reload after a version conflict and starts from the latest report', async () => {
      api.changeStatus.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'x', 'r2'));
      const sheet = await open();
      await userEvent.click(await within(sheet).findByRole('button', { name: 'Start review' }));
      const dialog = await screen.findByRole('dialog', { name: 'Start the review?' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Start review' }));
      expect(await within(dialog).findByText(/Someone changed this record/)).toBeInTheDocument();
      api.get.mockResolvedValue(detail({ reportStatus: 2, version: 2 }));
      await userEvent.click(within(dialog).getByRole('button', { name: 'Reload' }));
      await waitFor(() =>
        expect(within(sheet).queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument(),
      );
      expect(screen.queryByText(/Someone changed this record/)).not.toBeInTheDocument();
    });

    it('says a report that already moved on cannot be changed this way', async () => {
      api.changeStatus.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'r3'));
      const sheet = await open();
      await userEvent.click(await within(sheet).findByRole('button', { name: 'Start review' }));
      const dialog = await screen.findByRole('dialog', { name: 'Start the review?' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Start review' }));
      expect(await within(dialog).findByText(/already moved on/)).toBeInTheDocument();
    });

    it('shows a report that cannot be read in its own state', async () => {
      api.get.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'r4'));
      window.history.replaceState(null, '', '/ai-reports/?report=r1');
      renderScreen(<AiReportsPage />);
      const sheet = await screen.findByRole('dialog', { name: 'AI report' });
      expect(await within(sheet).findByText(/no longer exists or was deactivated/i)).toBeInTheDocument();
    });
  });
});

function renderScreenFor(id: string) {
  window.history.replaceState(null, '', `/ai-reports/?report=${id}`);
  return renderScreen(<AiReportsPage />);
}
