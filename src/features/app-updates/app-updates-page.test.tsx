import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { renderScreen } from '@/test/render';
import type * as AppUpdatesApiModule from './app-updates-api';
import { AppUpdatesPage } from './app-updates-page';
import type { AppVersion } from './types';

const api = vi.hoisted(() => ({ list: vi.fn(), set: vi.fn() }));
vi.mock('./app-updates-api', async (original) => ({
  ...(await original<typeof AppUpdatesApiModule>()),
  appUpdatesApi: api,
}));

const APK = 'https://downloads.example/bravynix-erp.apk';
const system = { id: null, displayName: 'System', roleName: null };
const row = (platform: 1 | 2, extra: Partial<AppVersion> = {}): AppVersion => ({
  platform,
  minimumVersion: null,
  updateUrl: null,
  version: 1,
  createdBy: system,
  createdAt: '2026-12-24T08:00:00.000Z',
  updatedBy: system,
  updatedAt: '2026-12-24T08:00:00.000Z',
  ...extra,
});
const forced = row(1, {
  minimumVersion: '1.2.0',
  updateUrl: APK,
  version: 3,
  updatedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
});

beforeEach(() => {
  api.list.mockReset();
  api.set.mockReset();
  api.list.mockResolvedValue([row(1), row(2)]);
  api.set.mockResolvedValue(forced);
});

async function open(platform: 'Android' | 'iPhone') {
  await userEvent.click(await screen.findByRole('button', { name: `Change ${platform}` }));
  return screen.getByRole('dialog');
}

async function fill(dialog: HTMLElement, version: string, url: string) {
  for (const [label, value] of [
    [/Oldest version allowed/, version],
    [/Download link/, url],
  ] as const) {
    const field = within(dialog).getByLabelText(label);
    await userEvent.clear(field);
    if (value) await userEvent.type(field, value);
  }
}

describe('AppUpdatesPage', () => {
  it('shows what is allowed for each platform and who changed it', async () => {
    api.list.mockResolvedValue([forced, row(2)]);
    renderScreen(<AppUpdatesPage />);
    const table = await screen.findByRole('table', { name: 'App versions' });
    expect(within(table).getByText('1.2.0')).toBeInTheDocument();
    expect(within(table).getByText(APK)).toBeInTheDocument();
    expect(within(table).getByText(/A. Rao/)).toBeInTheDocument();
    expect(within(table).getByText('Any version')).toBeInTheDocument();
    expect(within(table).getByText('Not set')).toBeInTheDocument();
    expect(within(table).getByText('Never')).toBeInTheDocument();
  });

  it('confirms a forced update before saving it, then reads the list again', async () => {
    api.list.mockResolvedValueOnce([row(1), row(2)]).mockResolvedValue([forced, row(2)]);
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '1.2.0', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    const confirm = screen.getByRole('dialog', { name: 'Force the Android update?' });
    expect(within(confirm).getByText(/older than 1.2.0 is stopped/)).toBeInTheDocument();
    expect(within(confirm).getByText(APK)).toBeInTheDocument();
    expect(api.set).not.toHaveBeenCalled();

    await userEvent.click(within(confirm).getByRole('button', { name: 'Force update' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.set).toHaveBeenCalledWith(1, { version: 1, minimumVersion: '1.2.0', updateUrl: APK });
    expect(screen.getByText('Saved the Android app settings')).toBeInTheDocument();
    expect(await screen.findByText('1.2.0')).toBeInTheDocument();
  });

  it('keeps what was typed when going back from the confirmation', async () => {
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('iPhone');
    await fill(dialog, '2.0.0', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
    expect(within(screen.getByRole('dialog')).getByLabelText(/Oldest version allowed/)).toHaveValue('2.0.0');
    expect(api.set).not.toHaveBeenCalled();
  });

  it('lifts a forced update without a second question', async () => {
    api.list.mockResolvedValue([forced, row(2)]);
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.set).toHaveBeenCalledWith(1, { version: 3, minimumVersion: null, updateUrl: APK });
  });

  it('writes nothing when nothing changed', async () => {
    api.list.mockResolvedValue([forced, row(2)]);
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.set).not.toHaveBeenCalled();
  });

  it('says what is wrong with the form and sends nothing', async () => {
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '1.2', '');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    expect(within(dialog).getByText('Write the version as 1.2.0.')).toBeInTheDocument();
    expect(within(dialog).getByText('Add the link the app is downloaded from.')).toBeInTheDocument();
    expect(api.set).not.toHaveBeenCalled();

    await userEvent.type(within(dialog).getByLabelText(/Oldest version allowed/), '.0');
    expect(within(dialog).queryByText('Write the version as 1.2.0.')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Add the link the app is downloaded from.')).not.toBeInTheDocument();
  });

  it('takes a link no longer than the API keeps', async () => {
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    expect(within(dialog).getByLabelText(/Download link/)).toHaveAttribute('maxlength', '500');
  });

  it('reloads the row when someone else changed it first', async () => {
    api.list.mockResolvedValueOnce([row(1), row(2)]).mockResolvedValue([forced, row(2)]);
    api.set.mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', 'x', 'req-1'));
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '1.1.0', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Force update' }));
    await userEvent.click(await within(screen.getByRole('dialog')).findByRole('button', { name: 'Reload' }));
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getByLabelText(/Oldest version allowed/)).toHaveValue(
        '1.2.0',
      ),
    );
  });

  it('keeps a field the server refused readable after going back', async () => {
    api.set.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'x', 'req-2', [
        { field: 'updateUrl', code: 'INVALID_FORMAT', message: 'This link cannot be used.' },
      ]),
    );
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '1.2.0', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Force update' }));
    await waitFor(() => expect(api.set).toHaveBeenCalled());
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
    const form = screen.getByRole('dialog');
    expect(await within(form).findByText('This link cannot be used.')).toBeInTheDocument();

    await userEvent.type(within(form).getByLabelText(/Download link/), '?v=2');
    expect(within(form).queryByText('This link cannot be used.')).not.toBeInTheDocument();
    expect(within(form).queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(within(form).getByRole('button', { name: 'Review' }));
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('drops a refusal about no field on going back', async () => {
    api.set.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-4'));
    renderScreen(<AppUpdatesPage />);
    const dialog = await open('Android');
    await fill(dialog, '1.2.0', APK);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Review' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Force update' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers to try again when the list cannot be read', async () => {
    api.list.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-3'));
    renderScreen(<AppUpdatesPage />);
    await userEvent.click(await screen.findByRole('button', { name: /Try again|Retry/ }));
    expect(await screen.findByRole('table', { name: 'App versions' })).toBeInTheDocument();
  });
});
