import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const row = (patch: object = {}) => ({
  institutionId: 'i1',
  institutionName: 'Sri Vidya High School',
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  aiEnabled: true,
  monthlyQuestionCap: null,
  effectiveCap: 3000,
  questionsToday: 42,
  questionsThisMonth: 2500,
  inputTokensThisMonth: 4_800_000,
  outputTokensThisMonth: 600_000,
  estimatedCostInr: '74.4000',
  capUsedPercent: 83,
  costPerQuestionInr: '0.2000',
  costFromOwnUse: true,
  version: 3,
  ...patch,
});
const meta = {
  page: 1,
  limit: 20,
  totalItems: 1,
  totalPages: 1,
  platform: {
    defaultMonthlyQuestionCap: 3000,
    paused: false,
    costPerQuestionInr: '0.2328',
    costFromOwnUse: false,
  },
};

test('Super Admin reads the AI use of an Institution, sees it near its cap and lowers the cap', async ({
  page,
}) => {
  await signIn(page);
  let current = row();
  const patched: object[] = [];
  await mockApi(page, 'platform/ai-usage?*', () => ({ ...envelope([current]), meta }));
  await mockApi(page, 'platform/institutions/i1/ai-settings', (route) => {
    patched.push(route.request().postDataJSON() as object);
    current = row({
      monthlyQuestionCap: 2000,
      effectiveCap: 2000,
      capUsedPercent: 125,
      version: 4,
    });
    return envelope(current);
  });

  await page.goto('/ai-usage/');
  await expect(page.getByRole('heading', { name: 'AI usage', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'AI usage' });
  await expect(table).toContainText('Sri Vidya High School');
  await expect(table).toContainText('83% of 3,000 (default)');
  await expect(table).toContainText('Near the cap');
  await expect(table).toContainText('₹600.00');
  const costs = page.getByRole('region', { name: 'What questions cost' });
  await costs.getByLabel('Number of questions').fill('1000');
  await expect(costs).toContainText('1,000 questions cost about ₹232.80');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: /Sri Vidya High School/ }).click();
  const dialog = page.getByRole('dialog', { name: 'AI settings for Sri Vidya High School' });
  await dialog.getByLabel(/Use the platform default/).uncheck();
  await dialog.getByLabel(/Questions a month/).fill('2000');
  await expect(dialog).toContainText('has asked 2,500 questions this month');
  await expect(dialog).toContainText('At most about ₹400.00 a month for 2,000 questions');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByText('Saved the AI settings of Sri Vidya High School')).toBeVisible();
  await expect(table).toContainText('125% of 2,000');
  await expect(table).toContainText('Cap reached');
  expect(patched).toEqual([{ version: 3, monthlyQuestionCap: 2000 }]);
});

test('the sidebar names AI usage', async ({ page }) => {
  await signIn(page);
  await mockApi(page, 'platform/ai-usage?*', () => ({ ...envelope([row()]), meta }));
  await page.goto('/ai-usage/');
  await expect(page.getByRole('link', { name: 'AI usage' })).toHaveAttribute('aria-current', 'page');
});
