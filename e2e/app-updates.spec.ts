import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const system = { id: null as string | null, displayName: 'System', roleName: null as string | null };
const row = (platform: 1 | 2) => ({
  platform,
  minimumVersion: null as string | null,
  updateUrl: null as string | null,
  version: 1,
  createdBy: system,
  createdAt: '2026-12-24T08:00:00.000Z',
  updatedBy: system,
  updatedAt: '2026-12-24T08:00:00.000Z',
});

test('an app update is forced after a confirmation, then shown', async ({ page }) => {
  await signIn(page);
  const rows = [row(1), row(2)];
  let sent: unknown;
  await mockApi(page, 'platform/app-versions', () => envelope(rows));
  await mockApi(page, 'platform/app-versions/1', (route) => {
    sent = route.request().postDataJSON();
    rows[0] = {
      ...rows[0]!,
      ...(sent as { minimumVersion: string; updateUrl: string }),
      version: 2,
      updatedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
    };
    return envelope(rows[0]);
  });

  await page.goto('/dashboard/');
  await page.getByRole('link', { name: 'App updates' }).click();
  await expect(page.getByRole('table', { name: 'App versions' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Change Android' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Oldest version allowed/).fill('1.2.0');
  await dialog.getByLabel(/Download link/).fill('https://downloads.example/bravynix-erp.apk');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Review' }).click();
  await expect(dialog.getByText(/older than 1.2.0 is stopped/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Force update' }).click();

  await expect(page.getByText('Saved the Android app settings')).toBeVisible();
  await expect(page.getByRole('table', { name: 'App versions' }).getByText('1.2.0')).toBeVisible();
  expect(sent).toEqual({
    version: 1,
    minimumVersion: '1.2.0',
    updateUrl: 'https://downloads.example/bravynix-erp.apk',
  });
});
