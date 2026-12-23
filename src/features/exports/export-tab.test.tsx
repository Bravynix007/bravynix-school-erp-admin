import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { exportPage, exportRun } from '@/test/exports';
import { renderScreen } from '@/test/render';
import { ExportTab } from './export-tab';

const api = vi.hoisted(() => ({ recent: vi.fn(), start: vi.fn(), downloadLink: vi.fn() }));
vi.mock('./exports-api', () => ({ exportsApi: api }));
const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));

beforeEach(() => {
  api.recent.mockReset();
  api.start.mockReset();
  api.downloadLink.mockReset();
  openDownload.mockReset();
});

const show = () => renderScreen(<ExportTab institutionId="i1" institutionName="Sri Vidya High School" />);
const LEGAL = 'Court order 41/2026 asks for the full student records';

async function openDialog() {
  await userEvent.click(await screen.findByRole('button', { name: 'Export data' }));
  return screen.getByRole('dialog', { name: 'Export all data of Sri Vidya High School?' });
}

describe('ExportTab', () => {
  it('lists the recent runs with their kind, status and contents, and offers the file of a Completed one', async () => {
    api.recent.mockResolvedValue(
      exportPage([
        exportRun({ id: 'e3', runStatus: 4, result: null, error: { code: 'EXPORT_FAILED', message: 'x' } }),
        exportRun({ id: 'e2', includesSensitive: true }),
        exportRun(),
      ]),
    );
    show();
    const table = await screen.findByRole('table', { name: 'Recent exports' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Failed');
    expect(rows[0]).toHaveTextContent('The export stopped before it could finish, and no file was made.');
    expect(within(rows[0]!).queryByRole('button', { name: /Download/ })).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Legal request');
    expect(rows[1]).toHaveTextContent('Completed');
    expect(rows[2]).toHaveTextContent('Standard');
    expect(rows[2]).toHaveTextContent('3 files, 1,700 rows');
    expect(rows[2]).toHaveTextContent('23-12-2026');
    expect(within(rows[2]!).getByRole('button', { name: /Download the export started/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export data' })).toBeEnabled();
  });

  it('says when there is no export, and that runs go after 7 days', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    show();
    expect(await screen.findByText('No exports in the last 7 days')).toBeInTheDocument();
  });

  it('shows a run in progress and holds the button until it finishes, saying why', async () => {
    api.recent.mockResolvedValue(exportPage([exportRun({ runStatus: 2, result: null, finishedAt: null })]));
    show();
    const table = await screen.findByRole('table', { name: 'Recent exports' });
    expect(within(table).getByText('Running')).toBeInTheDocument();
    expect(within(table).getByText('Writing the files')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Export data' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      'An export is running. You can start another when it finishes.',
    );
  });

  it('asks the list again while a run is in progress, until it is Completed', async () => {
    api.recent
      .mockResolvedValueOnce(
        exportPage([exportRun({ runStatus: 1, result: null, createdAt: new Date().toISOString() })]),
      )
      .mockResolvedValue(exportPage([exportRun()]));
    show();
    expect(await screen.findByText('Waiting to start')).toBeInTheDocument();
    expect(await screen.findByText('3 files, 1,700 rows', {}, { timeout: 4000 })).toBeInTheDocument();
    const calls = api.recent.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect(api.recent).toHaveBeenCalledTimes(calls);
  });

  it('starts an ordinary export, with no reason, then closes with a confirmation and reads the list again', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    api.start.mockResolvedValue({ exportId: 'e9', runStatus: 1 });
    show();
    const dialog = await openDialog();
    expect(within(dialog).getByText(/Photos and documents are listed by name/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Reason for the legal request/)).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() => expect(api.start).toHaveBeenCalledWith('i1', {}, expect.any(String)));
    expect(await screen.findByText('Export started. It appears below when it is ready.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.recent).toHaveBeenCalledTimes(2);
    // The Export data button is about to be disabled while the run goes, so focus goes to the list instead.
    expect(screen.getByRole('heading', { name: 'Recent exports' })).toHaveFocus();
  });

  it('needs a reason for a legal request before it asks the API, and sends it trimmed', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    api.start.mockResolvedValue({ exportId: 'e9', runStatus: 1 });
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByLabelText(/Legal request/));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    expect(within(dialog).getByText('Give the reason for the legal request.')).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByLabelText(/Reason for the legal request/), `  ${LEGAL} `);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() =>
      expect(api.start).toHaveBeenCalledWith(
        'i1',
        { includesSensitive: true, reason: LEGAL },
        expect.any(String),
      ),
    );
  });

  it('shows the API’s field error beside the reason', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    api.start.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'x', 'req-1', [
        { field: 'reason', code: 'TOO_SHORT', message: 'The reason is too short' },
      ]),
    );
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByLabelText(/Legal request/));
    await userEvent.type(within(dialog).getByLabelText(/Reason for the legal request/), LEGAL);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    expect(await within(dialog).findAllByText('The reason is too short')).not.toHaveLength(0);
  });

  it('says an export is already running, and a new try takes a new key after that refusal', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    api.start.mockRejectedValueOnce(new ApiError(409, 'EXPORT_ALREADY_RUNNING', 'x', 'req-1'));
    api.start.mockResolvedValueOnce({ exportId: 'e9', runStatus: 1 });
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    expect(
      await within(dialog).findByText(
        'An export of this Institution is already running. Wait for it to finish, then start another.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(2));
    expect(api.start.mock.calls[1]![2]).not.toBe(api.start.mock.calls[0]![2]);
  });

  it('sends the same key again when the first start may have landed', async () => {
    api.recent.mockResolvedValue(exportPage([]));
    api.start.mockRejectedValueOnce(new ApiError(409, 'IDEMPOTENCY_IN_PROGRESS', 'x', 'req-1'));
    api.start.mockResolvedValueOnce({ exportId: 'e9', runStatus: 1 });
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    expect(
      await within(dialog).findByText(
        'The export is still being started. Wait a moment, then check the list.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(2));
    expect(api.start.mock.calls[1]![2]).toBe(api.start.mock.calls[0]![2]);
  });

  it('downloads a Completed run through its link', async () => {
    api.recent.mockResolvedValue(exportPage([exportRun()]));
    api.downloadLink.mockResolvedValue({
      url: 'https://files.test/e1.zip',
      expiresAt: '2026-12-23T05:40:00.000Z',
    });
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Download the export started/ }));
    await waitFor(() => expect(openDownload).toHaveBeenCalledWith('https://files.test/e1.zip'));
    expect(api.downloadLink).toHaveBeenCalledWith('e1');
  });

  it('says a run past its 7 days is gone when its file is asked for', async () => {
    api.recent.mockResolvedValue(exportPage([exportRun()]));
    api.downloadLink.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'req-1'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Download the export started/ }));
    expect(
      await screen.findByText(
        'This export is no longer kept. Exports are removed 7 days after they finish; start a new one.',
      ),
    ).toBeInTheDocument();
    expect(openDownload).not.toHaveBeenCalled();
  });

  it('keeps the runs shown when a later poll of the list fails', async () => {
    api.recent
      .mockResolvedValueOnce(
        exportPage([exportRun({ runStatus: 1, result: null, createdAt: new Date().toISOString() })]),
      )
      .mockRejectedValue(new TypeError('Failed to fetch'));
    show();
    expect(await screen.findByText('Waiting to start')).toBeInTheDocument();
    await waitFor(() => expect(api.recent).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(screen.getByRole('table', { name: 'Recent exports' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Try again|Retry/ })).not.toBeInTheDocument();
  });

  it('keeps the dialog, the typed reason and its key when the connection drops at Start export', async () => {
    api.recent.mockResolvedValueOnce(exportPage([])).mockRejectedValue(new TypeError('Failed to fetch'));
    api.start
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ exportId: 'e9', runStatus: 1 });
    show();
    const dialog = await openDialog();
    await userEvent.click(within(dialog).getByLabelText(/Legal request/));
    await userEvent.type(within(dialog).getByLabelText(/Reason for the legal request/), LEGAL);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    // The start fails and the list asked again after it fails too; the dialog stays as it was.
    await waitFor(() => expect(api.recent).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByLabelText(/Reason for the legal request/)).toHaveValue(LEGAL);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() => expect(api.start).toHaveBeenCalledTimes(2));
    const [first, second] = api.start.mock.calls;
    expect(second![2]).toBe(first![2]);
  });

  it('says the list could not be loaded, with a retry', async () => {
    api.recent.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-1'));
    show();
    expect(await screen.findByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
  });
});
