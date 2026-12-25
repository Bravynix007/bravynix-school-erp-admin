import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const actor = { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' };
const name = 'Sri Venkateswara Vidyaranya Educational and Charitable Society of Rural Karnataka';
const school = 'Sri Venkateswara Vidyaranya Residential Higher Primary and High School, Kudligi';
const society = (deletionStatus: number) => ({
  id: 's1',
  code: 'SVES',
  name,
  status: 0,
  deletionStatus,
  deletedAt: null,
  institutionCount: 1,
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
  institutions: [{ id: 'i1', code: 'SVHS', name: school, status: 0, blockedSections: [] }],
  owners: [],
  createdBy: actor,
  createdAt: '2026-10-01T04:30:00.000Z',
  updatedBy: actor,
  updatedAt: '2026-10-02T04:30:00.000Z',
});
const preview = {
  institutions: [
    {
      id: 'i1',
      code: 'SVHS',
      name: school,
      students: 12412,
      staff: 340,
      guardians: 21030,
      files: 98000,
      fileBytes: 2_254_857_830,
      latestExport: null,
    },
  ],
  peopleRemoved: 33782,
  peopleKept: [
    {
      id: 'p2',
      displayName: 'Venkatanarasimharajuvaripeta Subrahmanyeswara Rao',
      reason: 'other_society',
    },
  ],
};

test('a deactivated Society’s deletion is scheduled and then cancelled, at 1024 px', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await signIn(page);
  let status = 0;
  let posted: unknown;
  await mockApi(page, 'platform/societies/s1', () => envelope(society(status)));
  await mockApi(page, 'platform/societies/s1/deletion-preview', () => envelope(preview));
  await mockApi(page, 'platform/institutions/i1/exports*', () => ({
    ...envelope([]),
    meta: { page: 1, limit: 20, totalItems: 0, totalPages: 0 },
  }));
  await mockApi(page, 'platform/societies/s1/deletion', (route) => {
    const method = route.request().method();
    if (method === 'POST') {
      posted = route.request().postDataJSON();
      status = 1;
      return envelope({ id: 's1', deletionStatus: 1, deletionDueAt: '2027-01-23T21:00:00.000Z' });
    }
    if (method === 'DELETE') {
      status = 0;
      return envelope({ id: 's1', deletionStatus: 0 });
    }
    return envelope({
      deletionStatus: status,
      deletionDueAt: '2027-01-23T21:00:00.000Z',
      scheduledBy: { id: 'p1', displayName: 'A. Rao' },
      scheduledAt: '2026-12-25T06:00:00.000Z',
      startedAt: null,
      deletedAt: null,
      progress: null,
    });
  });
  const noSidewaysScroll = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  await page.goto('/societies/workspace/?id=s1');
  await page.getByRole('button', { name: 'Schedule deletion' }).click();
  const sheet = page.getByRole('dialog', { name: `Delete the data of ${name}` });
  await expect(sheet.getByRole('listitem', { name: school })).toContainText('2.1 GB');
  expect(await sheet.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await axeViolations(page)).toEqual([]);

  await sheet.getByRole('checkbox', { name: 'The school does not want a copy' }).check();
  await sheet.getByLabel(`Why ${school} needs no copy`).fill('The trust keeps its own copy.');
  await sheet.getByLabel('Type the Society’s name to confirm').fill(name);
  await sheet.getByLabel('Digit 1 of 6').fill('123456');
  await sheet.getByRole('button', { name: /^Schedule deletion on/ }).click();

  await expect(sheet).toBeHidden();
  const card = page.getByRole('region', { name: 'Deletion' });
  await expect(card).toContainText('On 24-01-2027 02:30 IST');
  await expect(page.getByRole('button', { name: 'Reactivate' })).toHaveCount(0);
  expect(posted).toEqual({
    confirmName: name,
    totpCode: '123456',
    skippedExports: [{ institutionId: 'i1', reason: 'The trust keeps its own copy.' }],
    version: 3,
  });
  expect(await noSidewaysScroll()).toBe(true);
  expect(await axeViolations(page)).toEqual([]);

  await card.getByRole('button', { name: 'Cancel deletion' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel deletion' }).click();
  await expect(card.getByRole('button', { name: 'Schedule deletion' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reactivate' })).toBeVisible();
});
