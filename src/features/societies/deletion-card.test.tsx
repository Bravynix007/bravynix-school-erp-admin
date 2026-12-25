import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { exportPage, exportRun } from '@/test/exports';
import { renderScreen } from '@/test/render';
import { society } from '@/test/societies';
import { DeletionCard } from './deletion-card';
import type { DeletionPreview, DeletionState, SocietyDetail } from './types';
import { DELETION_POLL_MS } from './use-societies';

const api = vi.hoisted(() => ({ preview: vi.fn(), state: vi.fn(), schedule: vi.fn(), cancel: vi.fn() }));
vi.mock('./deletion-api', () => ({ deletionApi: api }));

const exportsApi = vi.hoisted(() => ({ recent: vi.fn(), start: vi.fn() }));
vi.mock('@/features/exports/exports-api', () => ({ exportsApi }));

const preview = (changes: Partial<DeletionPreview> = {}): DeletionPreview => ({
  institutions: [
    {
      id: 'i1',
      code: 'SVHS',
      name: 'Sri Vidya High School',
      students: 1412,
      staff: 1,
      guardians: 2103,
      files: 40,
      fileBytes: 5_242_880,
      latestExport: { id: 'e1', finishedAt: '2026-12-23T05:30:41.000Z' },
    },
    {
      id: 'i2',
      code: 'SVPS',
      name: 'Sri Vidya Primary School',
      students: 1,
      staff: 12,
      guardians: 1,
      files: 1,
      fileBytes: 900,
      latestExport: null,
    },
  ],
  peopleRemoved: 1,
  peopleKept: [
    { id: 'p1', displayName: 'A. Rao', reason: 'platform_admin' },
    { id: 'p2', displayName: 'Meena Iyer', reason: 'other_society' },
  ],
  ...changes,
});

const deactivated = (changes: Partial<SocietyDetail> = {}) => society({ status: 0, ...changes });

const state = (changes: Partial<DeletionState> = {}): DeletionState => ({
  deletionStatus: 1,
  deletionDueAt: new Date(Date.now() + 29.5 * 86_400_000).toISOString(),
  scheduledBy: { id: 'p1', displayName: 'A. Rao' },
  scheduledAt: '2026-12-25T06:00:00.000Z',
  startedAt: null,
  deletedAt: null,
  progress: null,
  ...changes,
});

const reload = vi.fn();
const show = (record: SocietyDetail = deactivated()) =>
  renderScreen(<DeletionCard society={record} reload={reload} />);

beforeEach(() => {
  for (const fn of [...Object.values(api), ...Object.values(exportsApi), reload]) fn.mockReset();
  api.preview.mockResolvedValue(preview());
  exportsApi.recent.mockResolvedValue(exportPage([]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Opens the sheet and waits until the counts are in. */
async function openSheet() {
  await userEvent.click(screen.getByRole('button', { name: 'Schedule deletion' }));
  const sheet = await screen.findByRole('dialog');
  await within(sheet).findByRole('listitem', { name: 'Sri Vidya High School' });
  return sheet;
}

async function confirm(sheet: HTMLElement, name = 'Sri Vidya Educational Society', code = '123456') {
  await userEvent.type(within(sheet).getByLabelText(/Type the Society’s name/), name);
  await userEvent.click(within(sheet).getByLabelText('Digit 1 of 6'));
  await userEvent.paste(code);
  await userEvent.click(
    within(sheet).getByRole('button', { name: /^Schedule deletion on \d{2}-\d{2}-\d{4}$/ }),
  );
}

async function tickNoCopy(sheet: HTMLElement, reason: string) {
  await userEvent.click(within(sheet).getByRole('checkbox', { name: 'The school does not want a copy' }));
  if (reason !== '') {
    await userEvent.type(within(sheet).getByLabelText(/Why Sri Vidya Primary School needs no copy/), reason);
  }
}

describe('DeletionCard', () => {
  it('says what a deletion covers and asks nothing until one is planned', () => {
    show(deactivated({ institutions: [] }));
    expect(screen.getByText(/Everything of its 0 schools is deleted 30 days/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Schedule deletion' })).toBeInTheDocument();
    expect(api.state).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
  });

  it('shows each school’s counts and export, and whose login stays', async () => {
    show();
    const sheet = await openSheet();
    const high = within(sheet).getByRole('listitem', { name: 'Sri Vidya High School' });
    expect(high).toHaveTextContent('1,412 students · 1 staff · 2,103 parents · 40 files (5 MB)');
    expect(high).toHaveTextContent(/Exported 23-12-2026.*kept for 7 days/);
    expect(within(high).queryByRole('button')).not.toBeInTheDocument();
    const primary = within(sheet).getByRole('listitem', { name: 'Sri Vidya Primary School' });
    expect(primary).toHaveTextContent('1 student · 12 staff · 1 parent · 1 file (900 B)');
    expect(primary).toHaveTextContent('No export yet.');
    expect(sheet).toHaveTextContent('1 person will lose their login');
    expect(sheet).toHaveTextContent('2 people will keep theirs');
    expect(sheet).toHaveTextContent('A. Rao, a BravyNix admin');
    expect(sheet).toHaveTextContent('Meena Iyer, also in another Society');
  });

  it('shows an export finished since the preview was read, and one still running', async () => {
    exportsApi.recent.mockImplementation((institutionId: string) =>
      Promise.resolve(
        exportPage([
          institutionId === 'i2'
            ? exportRun({ institutionId, runStatus: 2, finishedAt: null, result: null })
            : exportRun({ institutionId, finishedAt: '2026-12-24T05:30:41.000Z' }),
        ]),
      ),
    );
    show();
    const sheet = await openSheet();
    expect(await within(sheet).findByText(/Exported 24-12-2026/)).toBeInTheDocument();
    const primary = within(sheet).getByRole('listitem', { name: 'Sri Vidya Primary School' });
    expect(await within(primary).findByText('An export is running.')).toBeInTheDocument();
    expect(within(primary).queryByRole('button', { name: /Start export/ })).not.toBeInTheDocument();
  });

  it('starts an export of a school without one, without sending the deletion', async () => {
    exportsApi.start.mockResolvedValue({ operationId: 'e2' });
    show();
    const sheet = await openSheet();
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Start export of Sri Vidya Primary School' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Export all data of Sri Vidya Primary School?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    expect(await screen.findByText('Export of Sri Vidya Primary School started')).toBeInTheDocument();
    expect(exportsApi.start).toHaveBeenCalledWith('i2', expect.anything(), expect.any(String));
    expect(api.schedule).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /Export all data/ })).not.toBeInTheDocument();
  });

  it('asks for the name, the code and a reason before sending anything', async () => {
    show();
    const sheet = await openSheet();
    await tickNoCopy(sheet, '');
    await userEvent.click(within(sheet).getByRole('button', { name: /^Schedule deletion on/ }));
    expect(within(sheet).getByText('Type the Society’s name to confirm.')).toBeInTheDocument();
    expect(within(sheet).getByText('Enter the 6-digit code.')).toBeInTheDocument();
    expect(within(sheet).getByText('Say why this school needs no copy.')).toBeInTheDocument();
    // The first of them, down the sheet.
    expect(within(sheet).getByLabelText(/Why Sri Vidya Primary School needs no copy/)).toHaveFocus();
    expect(api.schedule).not.toHaveBeenCalled();
  });

  it('schedules with the typed name, the code, the reasons and the version', async () => {
    api.schedule.mockResolvedValue({
      id: 's1',
      deletionStatus: 1,
      deletionDueAt: '2027-01-23T21:00:00.000Z',
    });
    show();
    const sheet = await openSheet();
    await tickNoCopy(sheet, '  The trust has its own copy  ');
    await confirm(sheet);
    expect(await screen.findByText(/^Deletion scheduled for \d{2}-\d{2}-\d{4}$/)).toBeInTheDocument();
    expect(api.schedule).toHaveBeenCalledWith('s1', {
      confirmName: 'Sri Vidya Educational Society',
      totpCode: '123456',
      skippedExports: [{ institutionId: 'i2', reason: 'The trust has its own copy' }],
      version: 3,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends no reason for a school whose export finished after it was ticked', async () => {
    api.schedule.mockResolvedValue({
      id: 's1',
      deletionStatus: 1,
      deletionDueAt: '2027-01-23T21:00:00.000Z',
    });
    exportsApi.start.mockResolvedValue({ operationId: 'e2' });
    show();
    const sheet = await openSheet();
    await tickNoCopy(sheet, '');
    exportsApi.recent.mockImplementation((institutionId: string) =>
      Promise.resolve(exportPage([exportRun({ institutionId })])),
    );
    await userEvent.click(
      within(sheet).getByRole('button', { name: 'Start export of Sri Vidya Primary School' }),
    );
    const dialog = screen.getByRole('dialog', { name: /Export all data/ });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Start export' }));
    await waitFor(() =>
      expect(within(sheet).queryByRole('checkbox', { name: /does not want a copy/ })).not.toBeInTheDocument(),
    );
    await confirm(sheet);
    await waitFor(() => expect(api.schedule).toHaveBeenCalled());
    expect(api.schedule.mock.calls[0]![1]).not.toHaveProperty('skippedExports');
  });

  it('puts a wrong name and a wrong code beside their fields, and empties the code', async () => {
    api.schedule
      .mockRejectedValueOnce(new ApiError(422, 'CONFIRMATION_MISMATCH', 'x', 'req-1'))
      .mockRejectedValueOnce(new ApiError(422, 'MFA_INVALID', 'x', 'req-2'));
    show();
    const sheet = await openSheet();
    await confirm(sheet, 'Sri Vidya');
    expect(await within(sheet).findByText('That is not the name of this Society.')).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Digit 1 of 6')).toHaveValue('1');
    expect(within(sheet).getByLabelText(/Type the Society’s name/)).toHaveFocus();

    await userEvent.click(within(sheet).getByRole('button', { name: /^Schedule deletion on/ }));
    expect(await within(sheet).findByText(/That code is not right or was already used/)).toBeInTheDocument();
    expect(within(sheet).getByLabelText('Digit 1 of 6')).toHaveValue('');
    expect(within(sheet).getByLabelText('Digit 1 of 6')).toHaveFocus();
    expect(within(sheet).queryByText(/req-2/)).not.toBeInTheDocument();

    await userEvent.type(within(sheet).getByLabelText(/Type the Society’s name/), 'x');
    expect(within(sheet).queryByText(/That code is not right/)).not.toBeInTheDocument();
  });

  it('marks the schools the API still wants an export or a reason for', async () => {
    api.schedule.mockRejectedValue(
      new ApiError(422, 'EXPORT_MISSING', 'x', 'req-3', undefined, {
        institutions: [{ id: 'i2', name: 'Sri Vidya Primary School' }],
      }),
    );
    show();
    const sheet = await openSheet();
    await confirm(sheet);
    const primary = within(sheet).getByRole('listitem', { name: 'Sri Vidya Primary School' });
    expect(await within(primary).findByText(/Export this school first/)).toBeInTheDocument();
    expect(within(sheet).getByText(/Some schools have no export/)).toBeInTheDocument();
    await tickNoCopy(sheet, 'x');
    expect(within(sheet).queryByText(/Export this school first/)).not.toBeInTheDocument();
  });

  it.each([
    ['AUTH_LOCKED', 423, /authenticator is locked/],
    ['MFA_NOT_ENROLLED', 409, /authenticator is not set up/],
    ['INVALID_STATE', 409, /can’t be scheduled now/],
  ])('explains %s above the fields, in view, until something is changed', async (code, status, message) => {
    api.schedule.mockRejectedValue(new ApiError(status, code, 'x', 'req-4'));
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    show();
    const sheet = await openSheet();
    await confirm(sheet);
    const said = await within(sheet).findByText(message);
    const name = within(sheet).getByLabelText(/Type the Society’s name/);
    expect(said.compareDocumentPosition(name)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(scrolled.mock.contexts.some((element) => (element as Element).contains(said))).toBe(true);
    await userEvent.type(name, 'x');
    expect(within(sheet).queryByText(message)).not.toBeInTheDocument();
  });

  it('stays open while the deletion is being sent', async () => {
    api.schedule.mockReturnValue(new Promise(() => {}));
    show();
    const sheet = await openSheet();
    await confirm(sheet);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('sends no reason for a school that was unticked again', async () => {
    api.schedule.mockReturnValue(new Promise(() => {}));
    show();
    const sheet = await openSheet();
    await tickNoCopy(sheet, 'They have one');
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'The school does not want a copy' }));
    await confirm(sheet);
    expect(api.schedule.mock.calls[0]![1]).not.toHaveProperty('skippedExports');
  });

  it('puts the focus on the card when the sheet is closed', async () => {
    show();
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByRole('region', { name: 'Deletion' })).toHaveFocus());
  });

  it('offers to read the Society again when it changed under the sheet', async () => {
    api.schedule.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'x', 'req-5'));
    show();
    const sheet = await openSheet();
    await confirm(sheet);
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('retries a preview that failed, and keeps the button off until it answers', async () => {
    api.preview.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-6'));
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Schedule deletion' }));
    const sheet = await screen.findByRole('dialog');
    const retry = await within(sheet).findByRole('button', { name: /Retry|Try again/ });
    expect(within(sheet).getByRole('button', { name: /^Schedule deletion on/ })).toBeDisabled();
    await userEvent.click(retry);
    expect(await within(sheet).findByRole('listitem', { name: 'Sri Vidya High School' })).toBeInTheDocument();
  });

  it('shows when a scheduled deletion runs and who set it, and cancels it after a confirmation', async () => {
    api.state.mockResolvedValue(state());
    api.cancel.mockResolvedValue({ id: 's1', deletionStatus: 0 });
    show(deactivated({ deletionStatus: 1 }));
    expect(screen.getByText('Deletion scheduled')).toBeInTheDocument();
    expect(await screen.findByText(/IST, 30 days left\./)).toBeInTheDocument();
    expect(screen.getByText(/Scheduled by A\. Rao on 25-12-2026/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Schedule deletion' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel deletion' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('The Society stays deactivated and nothing is deleted.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel deletion' }));
    expect(await screen.findByText('Deletion cancelled')).toBeInTheDocument();
    expect(api.cancel).toHaveBeenCalledWith('s1');
    await waitFor(() => expect(screen.getByRole('region', { name: 'Deletion' })).toHaveFocus());
  });

  it('says a deletion that has started can no longer be cancelled', async () => {
    api.state.mockResolvedValue(state());
    api.cancel.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'req-7'));
    show(deactivated({ deletionStatus: 1 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel deletion' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel deletion' }));
    expect(await within(dialog).findByText(/can no longer be cancelled/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the step being deleted and offers nothing', async () => {
    api.state.mockResolvedValue(
      state({ deletionStatus: 2, progress: { step: 'files', stepsDone: 1, stepsTotal: 6 } }),
    );
    show(deactivated({ deletionStatus: 2 }));
    expect(await screen.findByText(/step 2 of 6/)).toBeInTheDocument();
    expect(screen.getByText('Deleting')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks again every few seconds while deleting, and keeps the last step when that fails', async () => {
    vi.useFakeTimers();
    api.state.mockResolvedValueOnce(
      state({ deletionStatus: 2, progress: { step: 'files', stepsDone: 1, stepsTotal: 6 } }),
    );
    api.state.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-9'));
    const after = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    show(deactivated({ deletionStatus: 2 }));
    await after(0);
    expect(api.state).toHaveBeenCalledTimes(1);
    await after(DELETION_POLL_MS);
    expect(api.state).toHaveBeenCalledTimes(2);
    // The failure reaches the screen a tick after the answer does.
    await after(1);
    expect(screen.getByText(/step 2 of 6/)).toBeInTheDocument();
    await after(DELETION_POLL_MS);
    expect(api.state).toHaveBeenCalledTimes(3);
  });

  it('reads the Society again when the deletion has moved on', async () => {
    api.state.mockResolvedValue(state({ deletionStatus: 2 }));
    show(deactivated({ deletionStatus: 1 }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it('offers a retry when the state can’t be read', async () => {
    api.state.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-8'));
    api.state.mockResolvedValue(state());
    show(deactivated({ deletionStatus: 1 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'Cancel deletion' })).toBeInTheDocument();
  });
});
