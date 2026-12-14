import { axeViolations, envelope, expect, mockApi, signIn, test } from './fixtures';

const base = {
  id: 'r1',
  createdAt: '2026-12-14T06:30:00.000Z',
  version: 1,
  institution: { id: 'i1', name: 'Sri Vidya High School' },
  society: { id: 's1', name: 'Sri Vidya Educational Society' },
  studentId: 'st1',
  reporter: { id: 'u1', displayName: 'Meera Iyer' },
  reason: 1,
  comment: null,
  reportedAnswer: 'The capital of France is Berlin.',
  reportStatus: 1,
  resolutionNote: null,
  statusChangedAt: null,
  statusChangedBy: null,
  chatPurgedAt: null,
};
const chatCopy = [
  {
    id: 'm1',
    sender: 'user',
    content: 'What is the capital of France?',
    createdAt: '2026-12-14T06:29:00.000Z',
  },
  {
    id: 'm2',
    sender: 'assistant',
    content: 'The capital of France is Berlin.',
    createdAt: '2026-12-14T06:29:30.000Z',
  },
];
const cursorMeta = { limit: 25, nextCursor: null, hasMore: false };

test('Super Admin reads a report with its chat, starts the review and resolves it with a note', async ({
  page,
}) => {
  await signIn(page);
  let current: Record<string, unknown> = { ...base, chatCopy };
  const posted: object[] = [];
  await mockApi(page, 'platform/societies?*', () => ({
    ...envelope([]),
    meta: { page: 1, limit: 100, totalItems: 0, totalPages: 0 },
  }));
  await mockApi(page, 'platform/ai-reports?*', () => ({
    ...envelope([{ ...current, chatCopy: undefined }]),
    meta: cursorMeta,
  }));
  await mockApi(page, 'platform/ai-reports/r1', () => envelope(current));
  await mockApi(page, 'platform/ai-reports/r1/status', (route) => {
    const body = route.request().postDataJSON() as { reportStatus: number; resolutionNote?: string };
    posted.push(body);
    current =
      body.reportStatus === 2
        ? {
            ...current,
            reportStatus: 2,
            version: 2,
            statusChangedAt: '2026-12-14T07:00:00.000Z',
            statusChangedBy: { id: 'p1', displayName: 'A. Rao' },
          }
        : {
            ...current,
            reportStatus: 3,
            version: 3,
            reportedAnswer: null,
            chatCopy: null,
            resolutionNote: body.resolutionNote,
            chatPurgedAt: '2026-12-14T07:05:00.000Z',
          };
    return envelope(current);
  });

  await page.goto('/ai-reports/');
  await expect(page.getByRole('heading', { name: 'AI reports', level: 1 })).toBeVisible();
  const table = page.getByRole('table', { name: 'AI reports' });
  await expect(table).toContainText('Sri Vidya High School');
  await expect(table).toContainText('Wrong answer');
  await expect(table).toContainText('New');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: /14-12-2026/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Report from Sri Vidya High School' });
  await expect(sheet.getByRole('region', { name: 'Chat copy' })).toContainText(
    'What is the capital of France?',
  );
  await expect(sheet.getByRole('region', { name: 'Chat copy' })).toContainText('Reported answer');
  expect(await axeViolations(page)).toEqual([]);

  await sheet.getByRole('button', { name: 'Start review' }).click();
  await page
    .getByRole('dialog', { name: 'Start the review?' })
    .getByRole('button', { name: 'Start review' })
    .click();
  await expect(sheet).toContainText('In review since');
  await expect(sheet.getByRole('button', { name: 'Start review' })).toHaveCount(0);

  await sheet.getByRole('button', { name: 'Resolve' }).click();
  const dialog = page.getByRole('dialog', { name: 'Resolve this report' });
  await expect(dialog).toContainText('deleted for good');
  await dialog.getByRole('button', { name: 'Resolve' }).click();
  await expect(dialog).toContainText('Write what was done about this report.');
  await dialog.getByLabel(/Resolution note/).fill('Prompt now rejects this question');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Resolve' }).click();

  const resolution = sheet.getByRole('region', { name: 'Resolution' });
  await expect(resolution).toContainText('Prompt now rejects this question');
  await expect(sheet.getByRole('region', { name: 'Chat copy' })).toHaveCount(0);
  expect(posted).toEqual([
    { version: 1, reportStatus: 2 },
    { version: 2, reportStatus: 3, resolutionNote: 'Prompt now rejects this question' },
  ]);
});
