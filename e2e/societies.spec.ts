import type { Page } from '@playwright/test';
import { axeViolations, envelope, expect, failure, linesOfWords, mockApi, signIn, test } from './fixtures';

const actor = { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' };
const stamps = {
  createdBy: actor,
  createdAt: '2026-10-01T04:30:00.000Z',
  updatedBy: actor,
  updatedAt: '2026-10-02T04:30:00.000Z',
};
const row = {
  id: 's1',
  code: 'SVES',
  name: 'Sri Vidya Educational Society',
  status: 1,
  institutionCount: 1,
  blocked: false,
  activeStudents: 200,
  activeStaff: 14,
  ...stamps,
};
const detail = (changes: object = {}) => ({
  ...row,
  description: 'A trust',
  email: 'office@svs.example.org',
  phone: null,
  website: null,
  foundedDate: '1998-06-01',
  address: { line1: '12 MG Road', line2: null, pincode: '560001' },
  version: 3,
  blockedSections: [],
  logoFileId: null,
  logoUrl: null,
  institutions: [
    {
      id: 'i1',
      code: 'SVHS',
      name: 'Sri Vidya High School',
      status: 1,
      blockedSections: [],
      activeStudents: 200,
      activeStaff: 14,
    },
  ],
  owners: [{ id: 'o1', displayName: 'Asha Rao', email: 'asha@example.org', accountStatus: 1 }],
  ...changes,
});
const page1 = (items: object[]) => ({
  success: true,
  statusCode: 200,
  code: 'OK',
  message: 'OK',
  data: items,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
  requestId: 'e2e',
});

async function listOf(page: Page, items: object[]) {
  await mockApi(page, 'platform/societies*', () => page1(items));
}

test('the Societies list opens a Society, which shows its Owners and Institutions', async ({ page }) => {
  await signIn(page);
  await listOf(page, [row]);
  await mockApi(page, 'platform/societies/s1', () => envelope(detail()));
  await page.goto('/societies/');
  await expect(page.getByText('SVES')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Students' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '200', exact: true })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByText('Sri Vidya Educational Society').click();
  await expect(page).toHaveURL(/\/societies\/workspace\/\?id=s1$/);
  await expect(page.getByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: /Owners/ }).click();
  await expect(page.getByText('Asha Rao')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test('onboarding a Society creates it with its Owner and opens it', async ({ page }) => {
  await signIn(page);
  let posted: unknown;
  await mockApi(
    page,
    'platform/societies',
    async (route) => {
      posted = route.request().postDataJSON();
      return envelope(detail({ id: 'new-1', name: 'Sunrise Trust' }), 'CREATED', 201);
    },
    201,
  );
  await mockApi(page, 'platform/societies/new-1', () =>
    envelope(detail({ id: 'new-1', name: 'Sunrise Trust' })),
  );

  await page.goto('/societies/new/');
  await page.getByLabel(/Society name/).fill('Sunrise Trust');
  await page.getByLabel(/^Code/).fill('SUNRISE');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByLabel(/Owner 1 email/).fill('asha@example.org');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('button', { name: 'Onboard Society' }).click();

  await expect(page).toHaveURL(/\/societies\/workspace\/\?id=new-1$/);
  expect(posted).toEqual({ name: 'Sunrise Trust', code: 'SUNRISE', owners: [{ email: 'asha@example.org' }] });
});

test('a taken code sends the operator back to the profile with the reason', async ({ page }) => {
  await signIn(page);
  await mockApi(
    page,
    'platform/societies',
    () => ({
      ...failure(409, 'DUPLICATE'),
      errors: [{ field: 'code', code: 'DUPLICATE', message: 'This code is already used' }],
    }),
    409,
  );
  await page.goto('/societies/new/');
  await page.getByLabel(/Society name/).fill('Sunrise Trust');
  await page.getByLabel(/^Code/).fill('SUNRISE');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByLabel(/Owner 1 email/).fill('asha@example.org');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('button', { name: 'Onboard Society' }).click();
  await expect(page.getByText('This code is already used')).toBeVisible();
  await expect(page.getByLabel(/Society name/)).toHaveValue('Sunrise Trust');
});

test('deactivating asks first, says what happens, and returns to the list', async ({ page }) => {
  await signIn(page);
  let deactivated = false;
  await mockApi(page, 'platform/societies/s1', (route) => {
    if (route.request().method() === 'DELETE') {
      deactivated = true;
      return envelope({ id: 's1', status: 0 });
    }
    return envelope(detail());
  });
  await listOf(page, []);

  await page.goto('/societies/workspace/?id=s1');
  await page.getByRole('button', { name: 'Deactivate' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/signed out/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Deactivate Society' }).click();
  await expect(page).toHaveURL(/\/societies\/$/);
  expect(deactivated).toBe(true);
});

test('a deactivated Society can be reactivated from its page', async ({ page }) => {
  await signIn(page);
  let status = 0;
  await mockApi(page, 'platform/societies/s1', () => envelope(detail({ status })));
  await mockApi(page, 'platform/societies/s1/reactivate', (route) => {
    expect(route.request().method()).toBe('POST');
    status = 1;
    return envelope({ id: 's1', status: 1 });
  });

  await page.goto('/societies/workspace/?id=s1');
  await page.getByRole('button', { name: 'Reactivate' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/can sign in to it again/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Reactivate Society' }).click();
  await expect(page.getByRole('button', { name: 'Deactivate' })).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('the open tab and the list search survive a refresh', async ({ page }) => {
  await signIn(page);
  await mockApi(page, 'platform/societies/s1', () => envelope(detail()));
  await listOf(page, [row]);

  await page.goto('/societies/workspace/?id=s1');
  await page.getByRole('tab', { name: /Owners/ }).click();
  await expect(page).toHaveURL(/id=s1&tab=owners$/);
  await page.reload();
  await expect(page.getByRole('tab', { name: /Owners/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Asha Rao')).toBeVisible();

  await page.goto('/societies/');
  await page.getByLabel('Search Societies').fill('vidya');
  await expect(page).toHaveURL(/\?q=vidya$/);
  await page.reload();
  await expect(page.getByLabel('Search Societies')).toHaveValue('vidya');
});

/** A 1×1 PNG: the smallest picture a browser can decode. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test('the operator uploads a Society logo, which is sent to the store, confirmed and set', async ({
  page,
}) => {
  const logoUrl = 'https://cdn.test/public/s1/_society/1/f9';
  let current: object = detail();
  const calls: string[] = [];
  let ticket: unknown;
  let stored: { method: string; type: string | undefined } | null = null;
  let set: unknown;
  await signIn(page);
  await mockApi(page, 'platform/societies/s1', () => envelope(current));
  await mockApi(page, 'files/uploads', (route) => {
    calls.push('FIL-01');
    ticket = route.request().postDataJSON();
    return envelope({
      fileId: 'f9',
      upload: {
        url: 'https://acct.r2.cloudflarestorage.com/upload/f9',
        method: 'PUT',
        fields: {},
        headers: { 'Content-Type': 'image/png' },
      },
    });
  });
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f9', async (route) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'PUT',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push('store');
    // Firefox and WebKit do not hand Playwright the bytes of a File body, so the request itself is checked.
    stored = { method: route.request().method(), type: route.request().headers()['content-type'] };
    return route.fulfill({ status: 200, headers: cors });
  });
  await mockApi(page, 'files/f9/confirm', () => {
    calls.push('FIL-02');
    return envelope({ id: 'f9', url: logoUrl });
  });
  await mockApi(page, 'platform/societies/s1/logo', (route) => {
    calls.push('PLT-48');
    set = route.request().postDataJSON();
    current = detail({ logoFileId: 'f9', logoUrl });
    return envelope(current);
  });
  await page.route('https://cdn.test/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  );

  await page.goto('/societies/workspace/?id=s1');
  await expect(page.getByText(/No logo yet/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page
    .getByLabel('Logo picture')
    .setInputFiles({ name: 'crest.png', mimeType: 'image/png', buffer: PNG });

  await expect(page.getByText('Logo saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Replace logo' })).toBeVisible();
  await expect(page.locator(`img[src="${logoUrl}"]`)).toHaveCount(2);
  expect(calls).toEqual(['FIL-01', 'store', 'FIL-02', 'PLT-48']);
  expect(ticket).toEqual({
    purpose: 1,
    societyId: 's1',
    contentType: 'image/png',
    sizeBytes: PNG.length,
    fileName: 'crest.png',
  });
  expect(stored).toEqual({ method: 'PUT', type: 'image/png' });
  expect(set).toEqual({ logoFileId: 'f9' });
  expect(await axeViolations(page)).toEqual([]);
});

test('a refused logo upload says why and leaves the Society as it was', async ({ page }) => {
  await signIn(page);
  await mockApi(page, 'platform/societies/s1', () => envelope(detail()));
  await mockApi(page, 'files/uploads', () => failure(415, 'FILE_TYPE_NOT_ALLOWED'), 415);

  await page.goto('/societies/workspace/?id=s1');
  await page
    .getByLabel('Logo picture')
    .setInputFiles({ name: 'crest.gif', mimeType: 'image/gif', buffer: PNG });

  await expect(page.getByText("This type of file can't be used here.")).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload logo' })).toBeVisible();
});

// A name may wrap inside a word too long for the column, and only then: an ordinary long word stays whole.
for (const width of [768, 1024, 1280]) {
  test(`the Societies list fits ${width} px with long names, and breaks only a word too long for it`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    await signIn(page);
    const name = 'Sri Venkateshwara Vidyanikethan Higher Primary and High School Whitefield';
    const oneWord = 'W'.repeat(68);
    await listOf(page, [
      { ...row, name, blocked: true },
      { ...row, id: 's2', name: oneWord, blocked: true },
    ]);
    await page.goto('/societies/');
    const table = page.getByRole('table', { name: 'Societies' });
    const longName = table.getByText(name, { exact: true });
    await expect(longName).toBeVisible();

    const overflow = await table.evaluate((el) => el.scrollWidth - el.parentElement!.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(await linesOfWords(longName, ['Venkateshwara', 'Vidyanikethan'])).toEqual([1, 1]);
    expect((await linesOfWords(table.getByText(oneWord), [oneWord]))[0]).toBeGreaterThan(1);
  });
}
