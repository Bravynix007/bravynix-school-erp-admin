import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const meta = (total: number) => ({ page: 1, limit: 20, totalItems: total, totalPages: total ? 1 : 0 });

test('a message to every school is written, checked and sent, then listed', async ({ page }) => {
  await signIn(page);
  const sent: object[] = [];
  let key: string | undefined;
  await mockApi(page, 'platform/messages*', (route) => {
    if (route.request().method() === 'POST') {
      key = route.request().headers()['idempotency-key'];
      sent.push({
        id: 'm1',
        ...(route.request().postDataJSON() as object),
        recipientCount: 7,
        createdBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
        createdAt: '2026-12-24T08:00:00.000Z',
      });
      return envelope({ id: 'm1', recipientCount: 7 }, 'SENDING', 202);
    }
    return { ...envelope(sent), meta: meta(sent.length) };
  });

  await page.goto('/dashboard/');
  await page.getByRole('link', { name: 'Messages' }).click();
  await expect(page.getByText('No messages yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'New message' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Who gets it/).selectOption('2');
  await dialog.getByLabel(/^Title/).fill('Maintenance');
  await dialog.getByLabel(/^Message/).fill('Down on Sunday, 6 to 7 AM.');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Review' }).click();
  await expect(dialog.getByText(/cannot be taken back/)).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('Sending to 7 people')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Messages sent' }).getByText('All staff')).toBeVisible();
  expect(key).toMatch(/^[0-9a-f-]{36}$/);
});
