import type { Page } from '@playwright/test';
import { envelope, expect, mockApi, signIn, test } from './fixtures';

/** Records every Content Security Policy refusal on the page, from before its first script. */
async function recordViolations(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __cspViolations: string[] }).__cspViolations = seen;
    document.addEventListener('securitypolicyviolation', (event) =>
      seen.push(`${event.effectiveDirective} ${event.blockedURI}`),
    );
  });
  return () => page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);
}

test('every page is served with the security headers (SDD 13.1)', async ({ page }) => {
  const response = await page.goto('/login/');
  const headers = response!.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).toContain("connect-src 'self' http://localhost:3000");
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
});

test('the sign-in page and the dashboard run under the policy without a refusal', async ({ page }) => {
  const violations = await recordViolations(page);
  await page.goto('/login/');
  await expect(page.getByRole('button', { name: /continue|send|code/i }).first()).toBeVisible();
  expect(await violations()).toEqual([]);

  await signIn(page);
  await mockApi(page, 'platform/dashboard', () =>
    envelope({
      societies: 3,
      institutions: 5,
      activeStudents: null,
      duesOutstandingAmount: '0.00',
      duesCollectedThisMonthAmount: '0.00',
      duesCollectedLastMonthAmount: '0.00',
      openAiReports: null,
    }),
  );
  await mockApi(page, 'platform/access-blocks*', () => envelope([]));
  await mockApi(page, 'platform/dues*', () => envelope([]));
  await page.goto('/dashboard/');
  await expect(page.getByText('Societies').first()).toBeVisible();
  expect(await violations()).toEqual([]);
});

test('the page cannot send data to an address the policy does not name', async ({ page }) => {
  const violations = await recordViolations(page);
  await page.goto('/login/');
  const sent = await page.evaluate(() =>
    window.fetch('https://elsewhere.example/collect', { method: 'POST', body: 'x' }).then(
      () => 'sent',
      () => 'blocked',
    ),
  );
  expect(sent).toBe('blocked');
  await expect
    .poll(violations)
    .toContainEqual(expect.stringMatching(/^connect-src https:\/\/elsewhere\.example/));
});
