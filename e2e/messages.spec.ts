import { axeViolations, envelope, expect, failure, mockApi, signIn, test } from './fixtures';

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

test('a failed send of a long message is in view on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await signIn(page);
  await mockApi(page, 'platform/messages*', () => ({ ...envelope([]), meta: meta(0) }));
  await page.goto('/messages/');
  await page.getByRole('button', { name: 'New message' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Who gets it/).selectOption('3');
  await dialog.getByLabel(/^Title/).fill('Maintenance');
  await dialog.getByLabel(/^Message/).fill('The app is down on Sunday.\n'.repeat(37));
  await dialog.getByRole('button', { name: 'Review' }).click();
  // From here the API fails: the newest route answers.
  await mockApi(page, 'platform/messages*', () => failure(500, 'INTERNAL_ERROR'), 500);
  // Read to the end of the message, as someone checking it would, then send.
  await dialog.getByText('The app is down on Sunday.').evaluate((text) => {
    text.scrollIntoView({ block: 'end' });
  });
  await dialog.getByRole('button', { name: 'Send' }).click();

  await expect(dialog.getByRole('alert')).toBeInViewport({ ratio: 1 });
  expect(await axeViolations(page)).toEqual([]);
});

test('a long link or word in a message leaves the other columns in view', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await signIn(page);
  await mockApi(page, 'platform/messages*', () => ({
    ...envelope([
      {
        id: 'm1',
        audienceType: 3,
        title: 'M'.repeat(100),
        body: `Read it at https://downloads.example/${'a'.repeat(80)}`,
        recipientCount: 12480,
        createdBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
        createdAt: '2026-12-24T08:00:00.000Z',
      },
    ]),
    meta: meta(1),
  }));
  await page.goto('/messages/');
  const table = page.getByRole('table', { name: 'Messages sent' });
  await expect(table.getByText('12,480')).toBeVisible();

  const beyond = await table.evaluate(
    (el) => el.getBoundingClientRect().width - el.parentElement!.clientWidth,
  );
  expect(beyond).toBeLessThanOrEqual(0);
});
