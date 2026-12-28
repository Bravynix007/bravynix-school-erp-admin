import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const entry = (id: string, action: string, changes: object = {}) => ({
  id,
  createdAt: '2026-12-10T04:45:30.000Z',
  societyId: 's1',
  institutionId: null,
  actor: { userId: 'u1', roleCode: 1, displayName: 'Ananya Rao', viaSupportAccess: false },
  action,
  entityType: 'owner',
  entityId: 'e1',
  outcome: 1,
  reason: null,
  requestId: 'req-9',
  oldValues: null,
  newValues: { displayName: 'Meera Iyer' },
  ...changes,
});
const cursorPage = (items: object[], nextCursor: string | null) => ({
  ...envelope(items),
  meta: { limit: 50, nextCursor, hasMore: nextCursor !== null },
});
const societyPage = {
  ...envelope([
    {
      id: 's1',
      code: 'SVES',
      name: 'Sri Vidya Educational Society',
      status: 1,
      institutionCount: 1,
      activeStudents: 200,
      activeStaff: 14,
      blocked: false,
      createdBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
      createdAt: '2026-10-01T04:30:00.000Z',
      updatedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
      updatedAt: '2026-10-02T04:30:00.000Z',
    },
  ]),
  meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
};

test('Super Admin reads the log, loads more, opens an entry and narrows to one person', async ({ page }) => {
  await signIn(page);
  const asked: string[] = [];
  await mockApi(page, 'platform/societies**', () => societyPage);
  await mockApi(page, 'platform/audit-logs**', (route) => {
    const url = new URL(route.request().url());
    asked.push(url.search);
    if (url.searchParams.get('actorId') === 'u1') return cursorPage([entry('a9', 'society.add')], null);
    return url.searchParams.get('cursor')
      ? cursorPage([entry('a2', 'owner.remove', { outcome: 2, newValues: null })], null)
      : cursorPage([entry('a1', 'owner.add')], 'c2');
  });

  await page.goto('/audit-log/');
  await expect(page.getByRole('heading', { name: 'Audit log', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'Audit log' });
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('10-12-2026 10:15:30');
  await expect(table).toContainText('Sri Vidya Educational Society');

  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).toContainText('Denied');
  expect(asked.at(-1)).toContain('cursor=c2');

  await table.getByText('10-12-2026 10:15:30').first().click();
  const sheet = page.getByRole('dialog', { name: 'Owner add' });
  await expect(sheet.getByRole('table', { name: 'Values before and after' })).toContainText('Meera Iyer');
  expect(await axeViolations(page)).toEqual([]);
  await sheet.getByRole('button', { name: 'Only this person' }).click();
  await expect(page.getByRole('button', { name: 'Remove filter Person: Ananya Rao' })).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
  expect(asked.at(-1)).toContain('actorId=u1');
  expect(asked.at(-1)).not.toContain('cursor');
});

test('the log reads on a phone without sideways scrolling, and with no accessibility violations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page);
  await mockApi(page, 'platform/societies**', () => societyPage);
  await mockApi(page, 'platform/audit-logs**', () => cursorPage([entry('a1', 'owner.add')], null));
  await page.goto('/audit-log/');
  await expect(page.getByRole('table', { name: 'Audit log' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
});
