import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const actor = { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' };
const stamps = {
  createdBy: actor,
  createdAt: '2026-10-23T04:45:00.000Z',
  updatedBy: actor,
  updatedAt: '2026-10-23T04:45:00.000Z',
};

const line = (status: number) => ({
  id: 'd1',
  invoiceNo: 'BNX/FY2026-27/0007',
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  institution: { id: 'i1', name: 'Sri Vidya High School' },
  periodStartDate: '2026-10-01',
  periodEndDate: '2026-12-31',
  totalAmount: '80000.00',
  dueStatus: status,
  dueDate: '2026-11-15',
  paidDate: status === 2 ? '2026-11-01' : null,
});
const full = (status: number) => ({
  ...line(status),
  studentCountAuto: 0,
  studentCount: 1650,
  studentCountNote: 'Counted from the register',
  priceRateId: 'r1',
  ratePerStudentAmount: '50.00',
  baseAmount: '82500.00',
  adjustmentAmount: '-2500.00',
  adjustmentNote: 'Festive discount',
  paymentMode: status === 2 ? 3 : null,
  paymentReference: null,
  cancelledAt: null,
  cancelledBy: null,
  cancelReason: null,
  version: status === 2 ? 2 : 1,
  paymentProof: null as object | null,
  ...stamps,
});
const page1 = (items: object[]) => ({
  ...envelope(items),
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
});

test('Super Admin raises a due, reads how it was worked out and marks it paid', async ({ page }) => {
  await signIn(page);
  let status: number | null = null;
  const raised: object[] = [];
  const paid: object[] = [];
  await mockApi(page, 'platform/dashboard', () =>
    envelope({
      societies: 1,
      institutions: 1,
      activeStudents: null,
      duesOutstandingAmount: status === 1 ? '80000.00' : '0.00',
      duesCollectedThisMonthAmount: status === 2 ? '80000.00' : '0.00',
      duesCollectedLastMonthAmount: '0.00',
      openAiReports: null,
    }),
  );
  await mockApi(page, 'platform/dues*', (route) => {
    if (route.request().method() === 'POST') {
      raised.push(route.request().postDataJSON());
      status = 1;
      return envelope(full(1), 'CREATED', 201);
    }
    return page1(status === null ? [] : [line(status)]);
  });
  await mockApi(page, 'platform/dues/d1', () => envelope(full(status ?? 1)));
  await mockApi(page, 'platform/dues/d1/mark-paid', (route) => {
    paid.push(route.request().postDataJSON());
    status = 2;
    return envelope(full(2));
  });
  await mockApi(page, 'platform/institutions/i1/due-quote*', () =>
    envelope({
      institutionId: 'i1',
      periodStartDate: '2026-10-01',
      periodEndDate: '2026-12-31',
      studentCountAuto: 0,
      priceRateId: 'r1',
      ratePerStudentAmount: '50.00',
      rateEffectiveFromDate: '2026-06-01',
      baseAmount: '0.00',
    }),
  );
  await mockApi(page, 'platform/institutions?*', () => ({
    ...envelope([
      {
        id: 'i1',
        societyId: 's1',
        societyName: 'Sri Vidya Educational Society',
        societyStatus: 1,
        code: 'SVHS',
        name: 'Sri Vidya High School',
        place: null,
        boardCode: null,
        status: 1,
        blockedSections: [],
        ...stamps,
      },
    ]),
    meta: { page: 1, limit: 8, totalItems: 1, totalPages: 1 },
  }));

  await page.goto('/dues/');
  await expect(page.getByRole('heading', { name: 'Dues and pricing', level: 1 })).toBeVisible();
  await expect(page.getByText('No dues yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Raise a due' }).first().click();
  const form = page.getByRole('dialog', { name: 'Raise a due' });
  await form.getByLabel(/^Institution/).fill('sri');
  await form.getByRole('button', { name: /Sri Vidya High School/ }).click();
  await form.getByLabel(/Period starts/).fill('2026-10-01');
  await form.getByLabel(/Period ends/).fill('2026-12-31');
  await form.getByLabel(/Students/).fill('1650');
  await form.getByLabel(/Where the count comes from/).fill('Counted from the register');
  await form.getByLabel(/^Adjustment/).fill('-2500');
  await form.getByLabel(/Note for the Owners/).fill('Festive discount');
  await expect(form.getByLabel('Amount of this due')).toContainText('₹80,000.00');
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Raise due' }).click();

  const sheet = page.getByRole('dialog', { name: 'BNX/FY2026-27/0007' });
  await expect(sheet).toBeVisible();
  await expect(page.getByText('Raised BNX/FY2026-27/0007')).toBeVisible();
  await expect(sheet.getByLabel('How the total was reached')).toContainText('1,650 students × ₹50.00');
  expect(raised).toEqual([
    {
      institutionId: 'i1',
      periodStartDate: '2026-10-01',
      periodEndDate: '2026-12-31',
      studentCount: 1650,
      studentCountNote: 'Counted from the register',
      adjustmentAmount: '-2500.00',
      adjustmentNote: 'Festive discount',
    },
  ]);
  expect(await axeViolations(page)).toEqual([]);

  await sheet.getByRole('button', { name: 'Mark as paid' }).click();
  const pay = page.getByRole('dialog', { name: /Mark BNX\/FY2026-27\/0007 as paid/ });
  await pay.getByLabel(/Paid on/).fill('2026-11-01');
  await pay.getByLabel(/Paid by/).selectOption({ label: 'UPI' });
  await pay.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(page.getByText('Marked as paid')).toBeVisible();
  await expect(sheet.getByText('Paid on')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Mark as paid' })).toHaveCount(0);
  expect(paid).toEqual([{ version: 1, paidDate: '2026-11-01', paymentMode: 3 }]);

  await page.reload();
  await expect(page.getByRole('dialog', { name: 'BNX/FY2026-27/0007' })).toBeVisible();
});

test('an Institution’s Dues tab lists its dues, and offers no new due once it is deactivated', async ({
  page,
}) => {
  await signIn(page);
  const institution = {
    id: 'i1',
    societyId: 's1',
    societyName: 'Sri Vidya Educational Society',
    societyStatus: 1,
    code: 'SVHS',
    name: 'Sri Vidya High School',
    place: null,
    boardCode: null,
    affiliationNumber: null,
    gstin: null,
    email: null,
    phone: null,
    telephone: null,
    address: { line1: null, line2: null, pincode: null },
    location: null,
    status: 0,
    version: 1,
    blockedSections: [],
    ...stamps,
  };
  await mockApi(page, 'platform/institutions/i1', () => envelope(institution));
  await mockApi(page, 'platform/dues*', () => page1([line(1)]));
  await page.goto('/institutions/workspace/?id=i1&tab=dues');
  await expect(page.getByText('BNX/FY2026-27/0007')).toBeVisible();
  await expect(page.getByText('1 due for Sri Vidya High School')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Raise a due' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
});

/** A 1×1 PNG: the smallest picture a browser can decode. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWkVfQAAAABJRU5ErkJggg==',
  'base64',
);

test('Super Admin marks a due paid with a proof, then previews, saves and removes it', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) violations.push(message.text());
  });
  let current = full(1);
  const calls: string[] = [];
  let paid: unknown;
  await signIn(page);
  await mockApi(page, 'platform/dues*', () => page1([line(current.dueStatus)]));
  await mockApi(page, 'platform/dues/d1', () => envelope(current));
  await mockApi(page, 'files/uploads', (route) => {
    calls.push(`FIL-01 ${JSON.stringify(route.request().postDataJSON())}`);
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
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f9', (route) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'PUT',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push('store');
    return route.fulfill({ status: 200, headers: cors });
  });
  await mockApi(page, 'files/f9/confirm', () => {
    calls.push('FIL-02');
    return envelope({ id: 'f9', url: null });
  });
  await mockApi(page, 'platform/dues/d1/mark-paid', (route) => {
    calls.push('PLT-29');
    paid = route.request().postDataJSON();
    current = {
      ...full(2),
      paymentProof: {
        fileId: 'f9',
        contentType: 'image/png',
        sizeBytes: PNG.length,
        attachedAt: '2026-11-01T05:00:00.000Z',
        attachedBy: actor,
      },
    };
    return envelope(current);
  });
  await mockApi(page, 'platform/dues/d1/payment-proof', (route) => {
    if (route.request().method() === 'DELETE') {
      current = full(2);
      return envelope(current);
    }
    return envelope({
      previewUrl: 'http://localhost:3000/local-store/preview',
      downloadUrl: 'http://localhost:3000/local-store/download',
      contentType: 'image/png',
      expiresAt: '2026-11-01T05:05:00.000Z',
    });
  });
  await page.route('http://localhost:3000/local-store/preview', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  );
  await page.route('http://localhost:3000/local-store/download', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'Content-Disposition': 'attachment; filename="payment-proof.png"' },
      body: PNG,
    }),
  );

  await page.goto('/dues/');
  await page.getByRole('row').filter({ hasText: 'BNX/FY2026-27/0007' }).click();
  const sheet = page.getByRole('dialog', { name: 'BNX/FY2026-27/0007' });
  await sheet.getByRole('button', { name: 'Mark as paid' }).click();
  const pay = page.getByRole('dialog', { name: /Mark BNX\/FY2026-27\/0007 as paid/ });
  await pay.getByLabel(/Paid on/).fill('2026-11-01');
  await pay.getByLabel(/Paid by/).selectOption({ label: 'UPI' });
  await pay
    .getByLabel('Payment proof file')
    .setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
  await expect(pay.getByText('receipt.png')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await pay.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(page.getByText('Marked as paid')).toBeVisible();
  expect(calls).toEqual([
    `FIL-01 ${JSON.stringify({ purpose: 15, institutionId: 'i1', contentType: 'image/png', sizeBytes: PNG.length, fileName: 'receipt.png' })}`,
    'store',
    'FIL-02',
    'PLT-29',
  ]);
  expect(paid).toEqual({ version: 1, paidDate: '2026-11-01', paymentMode: 3, proofFileId: 'f9' });

  const proof = sheet.getByRole('region', { name: 'Payment proof' });
  await proof.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('dialog', { name: 'Payment proof for BNX/FY2026-27/0007' });
  await expect(preview.getByRole('img', { name: 'Payment proof for BNX/FY2026-27/0007' })).toHaveJSProperty(
    'naturalWidth',
    1,
  );
  expect(await axeViolations(page)).toEqual([]);
  // The browser is handed the link and saves the attachment. WebKit raises no download event for a response the test
  // fulfils, so the check is that the browser asked for the file itself.
  const asked = page.waitForRequest('http://localhost:3000/local-store/download');
  await preview.getByRole('button', { name: 'Download' }).click();
  expect((await asked).isNavigationRequest()).toBe(true);
  await preview.getByRole('button', { name: 'Close', exact: true }).last().click();

  await proof.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove proof' }).click();
  await expect(proof.getByText(/No proof attached/)).toBeVisible();
  expect(violations).toEqual([]);
});
