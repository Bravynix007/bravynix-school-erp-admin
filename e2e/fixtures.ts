import { readFileSync } from 'node:fs';
import { test as base, type BrowserContext, type Locator, type Page, type Route } from '@playwright/test';

export const API = 'http://localhost:3000/v1';

export function envelope(data: unknown, code = 'OK', statusCode = 200) {
  return { success: true, statusCode, code, message: 'OK', data, meta: null, requestId: 'e2e' };
}

export function failure(statusCode: number, code: string, extra: Record<string, unknown> = {}) {
  return {
    success: false,
    statusCode,
    code,
    message: code,
    data: null,
    meta: null,
    requestId: 'e2e',
    ...extra,
  };
}

/** Answers one API path with a JSON envelope, for one tab or every tab; CORS preflights pass. */
export async function mockApi(
  target: Page | BrowserContext,
  path: string,
  reply: (route: Route) => unknown,
  status = 200,
) {
  await target.route(`${API}/${path}`, async (route) => {
    const cors = {
      'Access-Control-Allow-Origin': 'http://localhost:3001',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': '*',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({
      status,
      headers: cors,
      contentType: 'application/json',
      json: await reply(route),
    });
  });
}

/** A 1×1 PNG: the smallest picture a browser can decode. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

/** ME-01 of the Super Admin the console specs act as. */
const SUPER_ADMIN = {
  userType: 1,
  session: {
    activeContext: { roleCode: 1, societyId: null, societyName: null, isBlocked: false },
  },
  person: { email: 'ananya.rao@bravynix.in', firstName: 'Ananya', lastName: 'Rao', preferredLanguage: 'en' },
  contexts: [{ roleCode: 1, societyId: null, societyName: null, isBlocked: false }],
};

export const test = base.extend<{ signedOut: void }>({
  // Every page starts by asking /auth/refresh; by default there is no session, and whoever signs in is a Super Admin.
  signedOut: [
    async ({ page, context }, use) => {
      // For every tab a spec opens; a spec's own mock of a tab comes first.
      await mockApi(context, 'me', () => envelope(SUPER_ADMIN));
      await mockApi(page, 'auth/refresh', () => failure(401, 'REFRESH_TOKEN_INVALID'), 401);
      await use();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';

/** The operator already has a session: the page's first refresh succeeds. */
export async function signIn(page: Page) {
  await page.unroute(`${API}/auth/refresh`);
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'access-1' }));
}

/**
 * Presses "Send code" from the keyboard. Playwright's Firefox now and then loses the mouse press of a click made just
 * after a page loads (microsoft/playwright#44265), and the spec then waits for a code step that never comes.
 */
export async function pressSendCode(page: Page, name: string | RegExp = 'Send code') {
  await page.getByRole('button', { name }).press('Enter');
}

const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

/** WCAG 2.2 AA violations a scanner can find on the page as it is now. */
export async function axeViolations(page: Page) {
  // A button that has just been enabled is still fading in; a scan mid-fade reads colours it never keeps.
  await page.evaluate(async () => {
    const fades = document.getAnimations().filter((animation) => animation instanceof CSSTransition);
    await Promise.allSettled(fades.map((fade) => fade.finished));
  });
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    // @ts-expect-error axe is injected above
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return result.violations.map((v: { id: string; help: string; nodes: { target: unknown[] }[] }) => ({
      id: v.id,
      help: v.help,
      targets: v.nodes.map((n) => n.target.join(' ')),
    }));
  });
}

/** How many lines each of these words of an element's text is drawn on: 2 or more is a word broken in the middle. */
export async function linesOfWords(element: Locator, words: string[]): Promise<number[]> {
  return element.evaluate((node, wanted) => {
    const text = node.firstChild as Text;
    return wanted.map((word) => {
      const range = document.createRange();
      range.setStart(text, text.data.indexOf(word));
      range.setEnd(text, text.data.indexOf(word) + word.length);
      return range.getClientRects().length;
    });
  }, words);
}
