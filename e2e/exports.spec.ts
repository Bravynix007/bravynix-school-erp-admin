import type { Page, Route } from '@playwright/test';
import { API, axeViolations, envelope, expect, failure, mockApi, signIn, test } from './fixtures';

const actor = { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' };
const institution = {
  id: 'i1',
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  societyStatus: 1,
  code: 'SVHS',
  name: 'Sri Vidya High School',
  logoUrl: null,
  place: 'Whitefield',
  boardCode: 2,
  affiliationNumber: null,
  gstin: null,
  email: null,
  phone: null,
  telephone: null,
  address: { line1: '12 Lake Road', line2: null, pincode: null },
  location: null,
  status: 1,
  version: 2,
  blockedSections: [],
  activeStudents: 200,
  activeStaff: 14,
  createdBy: actor,
  createdAt: '2026-10-01T04:30:00.000Z',
  updatedBy: actor,
  updatedAt: '2026-10-02T04:30:00.000Z',
};
const cors = {
  'Access-Control-Allow-Origin': 'http://localhost:3001',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': '*',
};
const FILE_URL = 'https://files.test/export/e1';

/**
 * The runs of Institution i1 as PLT-51 answers them. PLT-38 adds a Queued run, which the worker settles on the
 * second read of the list; a second start while it runs is refused, as the API does.
 */
async function mockExports(page: Page, started: { body: unknown; key: string | null }[]) {
  const runs: Record<string, unknown>[] = [];
  let reads = 0;
  await page.route(`${API}/platform/institutions/i1/exports*`, async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (request.method() === 'POST') {
      started.push({ body: request.postDataJSON(), key: await request.headerValue('Idempotency-Key') });
      if (runs.some((run) => run.runStatus === 1 || run.runStatus === 2)) {
        return route.fulfill({ status: 409, headers: cors, json: failure(409, 'EXPORT_ALREADY_RUNNING') });
      }
      runs.unshift({
        id: 'e1',
        kind: 'export',
        runStatus: 1,
        institutionId: 'i1',
        includesSensitive: true,
        createdAt: new Date().toISOString(),
        startedAt: null,
        finishedAt: null,
        result: null,
        error: null,
      });
      return route.fulfill({
        status: 202,
        headers: cors,
        json: envelope({ exportId: 'e1', runStatus: 1 }, 'ACCEPTED', 202),
      });
    }
    reads += 1;
    if (runs[0] && reads > 2) {
      Object.assign(runs[0], {
        runStatus: 3,
        startedAt: new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        result: {
          fileId: 'f1',
          tables: [
            { name: 'students', rows: 412 },
            { name: 'fee_receipts', rows: 1250 },
          ],
        },
      });
    }
    return route.fulfill({
      status: 200,
      headers: cors,
      json: { ...envelope(runs), meta: { page: 1, limit: 20, totalItems: runs.length, totalPages: 1 } },
    });
  });
}

test('Super Admin starts a legal export of an Institution, watches it finish and downloads the ZIP', async ({
  page,
}) => {
  await signIn(page);
  const started: { body: unknown; key: string | null }[] = [];
  await mockApi(page, 'platform/institutions/i1', () => envelope(institution));
  await mockExports(page, started);
  await mockApi(page, 'platform/exports/e1/download', () =>
    envelope({ url: FILE_URL, expiresAt: new Date(Date.now() + 300_000).toISOString() }),
  );
  await page.route(FILE_URL, (route) =>
    route.fulfill({
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="institution-export-SVHS-2026-12-23.zip"',
      },
      body: Buffer.from([0x50, 0x4b, 0x05, 0x06, ...Array<number>(18).fill(0)]),
    }),
  );

  await page.goto('/institutions/workspace/?id=i1&tab=export');
  await expect(page.getByText('No exports in the last 7 days')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Export data' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export all data of Sri Vidya High School?' });
  await dialog.getByLabel(/Legal request/).check();
  await dialog.getByRole('button', { name: 'Start export' }).click();
  await expect(dialog.getByText('Give the reason for the legal request.')).toBeVisible();
  expect(started).toEqual([]);
  expect(await axeViolations(page)).toEqual([]);

  await dialog.getByLabel(/Reason for the legal request/).fill('Court order 41/2026 asks for the records');
  await dialog.getByRole('button', { name: 'Start export' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Export started. It appears below when it is ready.')).toBeVisible();
  expect(started).toHaveLength(1);
  expect(started[0]!.body).toEqual({
    includesSensitive: true,
    reason: 'Court order 41/2026 asks for the records',
  });
  expect(started[0]!.key).toMatch(/^[0-9a-f-]{36}$/);

  const table = page.getByRole('table', { name: 'Recent exports' });
  await expect(page.getByRole('button', { name: 'Export data' })).toBeDisabled();
  // The list is asked again every 2 seconds until the run is Completed.
  await expect(table.getByText('2 files, 1,662 rows')).toBeVisible({ timeout: 10_000 });
  await expect(table.getByText('Legal request')).toBeVisible();
  await expect(table.getByText('Completed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export data' })).toBeEnabled();
  expect(await axeViolations(page)).toEqual([]);

  // The console hands the short-lived link to the browser, which saves the attachment. WebKit raises no download
  // event for a response the test fulfils, so the check is that the browser asked for the file itself.
  const fileRequest = page.waitForRequest(FILE_URL);
  await table.getByRole('button', { name: /Download the export started/ }).click();
  expect((await fileRequest).isNavigationRequest()).toBe(true);
});

test('the API refuses a second export while one runs, and the dialog says so', async ({ page }) => {
  await signIn(page);
  await mockApi(page, 'platform/institutions/i1', () => envelope(institution));
  await page.route(`${API}/platform/institutions/i1/exports*`, (route: Route) => {
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (method === 'POST') {
      return route.fulfill({ status: 409, headers: cors, json: failure(409, 'EXPORT_ALREADY_RUNNING') });
    }
    return route.fulfill({
      status: 200,
      headers: cors,
      json: { ...envelope([]), meta: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } },
    });
  });
  await page.goto('/institutions/workspace/?id=i1&tab=export');
  await page.getByRole('button', { name: 'Export data' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Start export' }).click();
  await expect(
    dialog.getByText(
      'An export of this Institution is already running. Wait for it to finish, then start another.',
    ),
  ).toBeVisible();
});
