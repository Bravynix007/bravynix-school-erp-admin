import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as SocietiesApiModule from '@/features/societies/societies-api';
import type * as InstitutionsApiModule from '@/features/institutions/institutions-api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { institution } from '@/test/blocks';
import { entry } from '@/test/audit';
import { institutionDetail } from '@/test/pricing';
import { renderScreen } from '@/test/render';
import { summary } from '@/test/societies';
import { AuditLogPage } from './audit-log-page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const audit = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('./audit-api', () => ({ auditApi: audit }));
const societies = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/societies/societies-api', async (original) => ({
  ...(await original<typeof SocietiesApiModule>()),
  societiesApi: societies,
}));
const institutions = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn() }));
vi.mock('@/features/institutions/institutions-api', async (original) => ({
  ...(await original<typeof InstitutionsApiModule>()),
  institutionsApi: institutions,
}));

const page = (items: ReturnType<typeof entry>[], nextCursor: string | null = null) => ({ items, nextCursor });
const lastQuery = () => audit.list.mock.calls.at(-1)![0] as Record<string, unknown>;
const lastCursor = () => audit.list.mock.calls.at(-1)![1] as string | undefined;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T06:00:00Z'));
  for (const fn of [audit.list, societies.list, institutions.list, institutions.get]) fn.mockReset();
  audit.list.mockResolvedValue(page([entry()]));
  // PLT-02 lists deleted Societies only when asked for them.
  societies.list.mockImplementation(({ status }: { status: string }) => {
    const items =
      status === 'deleted'
        ? [summary({ id: 's3', name: 'Banyan Trust', code: 'BT', status: 0, deletionStatus: 3 })]
        : [summary(), summary({ id: 's2', name: 'Lotus Trust', code: 'LT' })];
    return Promise.resolve({ items, meta: { page: 1, limit: 100, totalItems: items.length, totalPages: 1 } });
  });
  institutions.get.mockResolvedValue(institutionDetail({ id: 'i1', name: 'Sri Vidya High School' }));
  institutions.list.mockResolvedValue({
    items: [institution()],
    meta: { page: 1, limit: 8, totalItems: 1, totalPages: 1 },
  });
  window.history.replaceState(null, '', '/audit-log/');
});
afterEach(() => vi.useRealTimers());

describe('AuditLogPage', () => {
  it('lists each entry with its time, person and role, action in words and code, and Society', async () => {
    audit.list.mockResolvedValue(
      page([
        entry(),
        entry({
          id: 'a2',
          action: 'login.fail',
          outcome: 3,
          societyId: null,
          actor: { userId: null, roleCode: null, displayName: null, viaSupportAccess: false },
        }),
        entry({
          id: 'a3',
          outcome: 2,
          actor: { userId: 'u2', roleCode: 2, displayName: 'Meera Iyer', viaSupportAccess: true },
        }),
      ]),
    );
    renderScreen(<AuditLogPage />);
    expect(await screen.findByRole('heading', { name: 'Audit log', level: 1 })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Audit log' });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent('10-12-2026 10:15:30');
    expect(rows[1]).toHaveTextContent('Ananya Rao');
    expect(rows[1]).toHaveTextContent('Super Admin');
    expect(rows[1]).toHaveTextContent('Owner add');
    expect(rows[1]).toHaveTextContent('owner.add');
    await waitFor(() => expect(rows[1]).toHaveTextContent('Sri Vidya Educational Society'));
    expect(rows[1]).not.toHaveTextContent('Success');
    expect(rows[2]).toHaveTextContent('Failed');
    expect(rows[2]).toHaveTextContent('Background job');
    expect(rows[2]).toHaveTextContent('The platform');
    expect(rows[3]).toHaveTextContent('Denied');
    expect(rows[3]).toHaveTextContent('Support session');
    expect(screen.getByText('3 entries')).toBeInTheDocument();
    expect(lastQuery()).toEqual({ limit: 50 });
  });

  it('loads the next page with the cursor and says when the log ends', async () => {
    const user = userEvent.setup();
    audit.list
      .mockResolvedValueOnce(page([entry()], 'c2'))
      .mockResolvedValueOnce(page([entry({ id: 'a2', action: 'society.add' })]));
    renderScreen(<AuditLogPage />);
    expect(await screen.findByText('1 entry so far')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('2 entries')).toBeInTheDocument();
    expect(lastCursor()).toBe('c2');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(screen.getByText('That is the whole log for these filters.')).toBeInTheDocument();
  });

  it('keeps what was read and says so when the next page cannot be loaded', async () => {
    const user = userEvent.setup();
    audit.list
      .mockResolvedValueOnce(page([entry()], 'c2'))
      .mockRejectedValueOnce(new ApiError(400, 'CURSOR_INVALID', 'x', 'req-5'));
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText(/The log changed while you were reading it/)).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument();
  });

  it('narrows by Society, who acted, and dates, and starts again from the newest entry', async () => {
    renderScreen(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit log' });
    await screen.findByRole('option', { name: 'Lotus Trust' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Society' }), { target: { value: 's2' } });
    await waitFor(() => expect(lastQuery()).toEqual({ societyId: 's2', limit: 50 }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Who' }), { target: { value: '1' } });
    await waitFor(() => expect(lastQuery()).toMatchObject({ societyId: 's2', actorRoleCode: 1 }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Dates' }), { target: { value: '7d' } });
    await waitFor(() =>
      expect(lastQuery()).toEqual({
        societyId: 's2',
        actorRoleCode: 1,
        from: '2026-12-07',
        to: '2026-12-13',
        limit: 50,
      }),
    );
    expect(lastCursor()).toBeUndefined();
    expect(window.location.search).toContain('range=7d');
  });

  it('filters by a whole action only, and says what it waits for until then', async () => {
    const user = userEvent.setup();
    renderScreen(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit log' });
    await user.type(screen.getByRole('searchbox', { name: 'Search by action' }), 'owner');
    expect(await screen.findByText(/keep typing/)).toBeInTheDocument();
    expect(lastQuery()).toEqual({ limit: 50 });
    await user.type(screen.getByRole('searchbox', { name: 'Search by action' }), '.add');
    await waitFor(() => expect(lastQuery()).toEqual({ action: 'owner.add', limit: 50 }));
    expect(screen.queryByText(/keep typing/)).not.toBeInTheDocument();
  });

  it('asks for the days typed, and refuses an end before the start without asking', async () => {
    renderScreen(<AuditLogPage />);
    await screen.findByRole('table', { name: 'Audit log' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Dates' }), { target: { value: 'custom' } });
    fireEvent.change(await screen.findByLabelText('From'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(lastQuery()).toEqual({ from: '2026-12-01', limit: 50 }));
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-08' } });
    await waitFor(() => expect(lastQuery()).toEqual({ from: '2026-12-01', to: '2026-12-08', limit: 50 }));
    const calls = audit.list.mock.calls.length;
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } });
    expect(await screen.findByText('The last day cannot be before the first day.')).toBeInTheDocument();
    expect(lastQuery()).not.toHaveProperty('to', '2026-11-20');
    expect(audit.list.mock.calls.length).toBeLessThanOrEqual(calls + 1);
  });

  it('opens an entry beside the list with who, where and what changed', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(
      page([
        entry({
          institutionId: 'i1',
          oldValues: { displayName: 'Meera' },
          newValues: { displayName: 'Meera Iyer' },
        }),
      ]),
    );
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    const sheet = await screen.findByRole('dialog', { name: 'Owner add' });
    expect(within(sheet).getByText('Success')).toBeInTheDocument();
    expect(within(sheet).getByText('Ananya Rao')).toBeInTheDocument();
    expect(within(sheet).getByText('req-9')).toBeInTheDocument();
    expect(await within(sheet).findByRole('link', { name: 'Sri Vidya High School' })).toBeInTheDocument();
    const diff = within(sheet).getByRole('table', { name: 'Values before and after' });
    expect(within(diff).getByRole('rowheader', { name: 'displayName' })).toBeInTheDocument();
    expect(within(diff).getByText('Meera')).toBeInTheDocument();
    expect(within(diff).getByText('Meera Iyer')).toBeInTheDocument();
  });

  it('says so when an entry recorded no values, and never shows a login’s empty diff', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(page([entry({ action: 'auth.login', oldValues: null, newValues: null })]));
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('This entry recorded no values.')).toBeInTheDocument();
    expect(within(sheet).queryByRole('table')).not.toBeInTheDocument();
  });

  it('narrows to a person from the list, shows it as a chip, and takes it away', async () => {
    const user = userEvent.setup();
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByRole('button', { name: 'Ananya Rao' }));
    await waitFor(() => expect(lastQuery()).toEqual({ actorId: 'u1', limit: 50 }));
    const chip = await screen.findByRole('button', { name: 'Remove filter Person: Ananya Rao' });
    expect(window.location.search).toContain('person=u1');
    await user.click(chip);
    await waitFor(() => expect(lastQuery()).toEqual({ limit: 50 }));
    expect(window.location.search).not.toContain('person');
  });

  it('narrows to the Society and the Institution of an entry from its sheet', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(page([entry({ institutionId: 'i1' })]));
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    await user.click(await screen.findByRole('button', { name: 'Only this Institution' }));
    await waitFor(() => expect(lastQuery()).toEqual({ institutionId: 'i1', limit: 50 }));
    expect(
      await screen.findByRole('button', { name: 'Remove filter Institution: Sri Vidya High School' }),
    ).toBeInTheDocument();
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    await user.click(await screen.findByRole('button', { name: 'Only this Society' }));
    await waitFor(() => expect(lastQuery()).toEqual({ societyId: 's1', institutionId: 'i1', limit: 50 }));
  });

  it('names a deleted Society, offers it as a filter, and opens nothing of its schools', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(
      page([entry({ action: 'society.purge', societyId: 's3', institutionId: 'i3' })]),
    );
    renderScreen(<AuditLogPage />);
    const table = await screen.findByRole('table', { name: 'Audit log' });
    await waitFor(() => expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Banyan Trust'));
    expect(screen.getByRole('option', { name: 'Banyan Trust (deleted)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Lotus Trust' })).toBeInTheDocument();

    await user.click(screen.getByText('10-12-2026 10:15:30'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('link', { name: 'Banyan Trust' })).toHaveAttribute(
      'href',
      '/societies/workspace?id=s3',
    );
    expect(within(sheet).getByText('Deleted with its Society')).toBeInTheDocument();
    expect(institutions.get).not.toHaveBeenCalled();

    await user.click(within(sheet).getByRole('button', { name: 'Only this Society' }));
    await waitFor(() => expect(lastQuery()).toEqual({ societyId: 's3', limit: 50 }));
    expect(screen.getByRole('combobox', { name: 'Society' })).toHaveValue('s3');
  });

  it('offers no narrowing to a person for an entry made by the system', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(
      page([
        entry({
          societyId: null,
          actor: { userId: null, roleCode: null, displayName: null, viaSupportAccess: false },
        }),
      ]),
    );
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: 'Only this person' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Only this Society' })).not.toBeInTheDocument();
    expect(screen.getByText('The platform', { selector: 'dd' })).toBeInTheDocument();
  });

  it('shows "System" for an entry no person made, in the list and in the sheet', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(
      page([
        entry({
          action: 'import.finished',
          societyId: null,
          entityType: null,
          entityId: null,
          requestId: null,
          actor: { userId: null, roleCode: null, displayName: null, viaSupportAccess: false },
        }),
      ]),
    );
    renderScreen(<AuditLogPage />);
    const row = (await screen.findAllByRole('row'))[1]!;
    expect(row).toHaveTextContent('System');
    expect(row).toHaveTextContent('Background job');
    expect(within(row).queryByRole('button', { name: 'System' })).not.toBeInTheDocument();
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    const sheet = await screen.findByRole('dialog', { name: 'Import finished' });
    expect(within(sheet).getByText('System')).toBeInTheDocument();
    expect(within(sheet).queryByText('Request ID')).not.toBeInTheDocument();
    expect(within(sheet).queryByText('Record')).not.toBeInTheDocument();
  });

  it('names the person of a link from the entries it reads', async () => {
    window.history.replaceState(null, '', '/audit-log/?person=u1');
    renderScreen(<AuditLogPage />);
    expect(
      await screen.findByRole('button', { name: 'Remove filter Person: Ananya Rao' }),
    ).toBeInTheDocument();
    expect(lastQuery()).toEqual({ actorId: 'u1', limit: 50 });
  });

  it('takes the Institution away when its chip is removed', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/audit-log/?institution=i1');
    renderScreen(<AuditLogPage />);
    const chip = await screen.findByRole('button', {
      name: 'Remove filter Institution: Sri Vidya High School',
    });
    await waitFor(() => expect(lastQuery()).toEqual({ institutionId: 'i1', limit: 50 }));
    await user.click(chip);
    await waitFor(() => expect(lastQuery()).toEqual({ limit: 50 }));
    expect(window.location.search).not.toContain('institution');
  });

  it('gives the reason of an entry that was refused', async () => {
    const user = userEvent.setup();
    audit.list.mockResolvedValue(page([entry({ outcome: 2, reason: 'Only a Super Admin may do this' })]));
    renderScreen(<AuditLogPage />);
    await user.click(await screen.findByText('10-12-2026 10:15:30'));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Reason')).toBeInTheDocument();
    expect(within(sheet).getByText('Only a Super Admin may do this')).toBeInTheDocument();
  });

  it('opens with the filters of its address', async () => {
    window.history.replaceState(null, '', '/audit-log/?society=s2&role=2&range=today&person=u9&q=owner.add');
    renderScreen(<AuditLogPage />);
    await waitFor(() =>
      expect(lastQuery()).toEqual({
        societyId: 's2',
        actorId: 'u9',
        actorRoleCode: 2,
        action: 'owner.add',
        from: '2026-12-13',
        to: '2026-12-13',
        limit: 50,
      }),
    );
  });

  it('says when nothing matches a filter, and when nothing is logged at all', async () => {
    audit.list.mockResolvedValue(page([]));
    const first = renderScreen(<AuditLogPage />);
    expect(await screen.findByText('Nothing logged yet')).toBeInTheDocument();
    first.unmount();
    window.history.replaceState(null, '', '/audit-log/?role=1');
    renderScreen(<AuditLogPage />);
    expect(await screen.findByText('No entries match')).toBeInTheDocument();
  });

  it('shows a refusal as the access panel, and any other failure with Try again', async () => {
    const user = userEvent.setup();
    audit.list.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-7'));
    renderScreen(<AuditLogPage />);
    expect(await screen.findByText('INTERNAL_ERROR')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Audit log' })).toBeInTheDocument();
  });

  it('shows the access panel when the API says 403', async () => {
    audit.list.mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'x', 'req-8'));
    renderScreen(<AuditLogPage />);
    expect(await screen.findByText(/don.t have access/i)).toBeInTheDocument();
  });
});
