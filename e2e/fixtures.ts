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
    async ({ page, context }, use, info) => {
      const start = Date.now();
      const log: string[] = [];
      const note = (line: string) => log.push(`${Date.now() - start} ${line}`);
      page.on('console', (m) => note(`console ${m.type()} ${m.text()}`));
      page.on('pageerror', (e) => note(`pageerror ${e.message}`));
      page.on('request', (r) => note(`request ${r.method()} ${r.url()}`));
      page.on('requestfinished', (r) => note(`finished ${r.method()} ${r.url()}`));
      page.on('requestfailed', (r) => note(`failed ${r.method()} ${r.url()} ${r.failure()?.errorText}`));
      page.on('framenavigated', (f) => f === page.mainFrame() && note(`navigated ${f.url()}`));
      await page.addInitScript(() => {
        const name = (t: EventTarget | null) => {
          const e = t as HTMLElement | null;
          return e?.tagName
            ? `${e.tagName} ${e.getAttribute('type') ?? ''} "${e.textContent?.slice(0, 20)}"`
            : String(t);
        };
        const types = ['pointerdown', 'mousedown', 'mouseup', 'click', 'submit', 'input', 'blur', 'focusin'];
        for (const type of types) {
          for (const capture of [true, false]) {
            window.addEventListener(
              type,
              (e) => {
                const at = e instanceof MouseEvent ? ` at ${e.clientX},${e.clientY}` : '';
                console.log(
                  `dom ${type} ${capture ? 'down' : 'up'} ${name(e.target)}${at} prevented=${e.defaultPrevented}`,
                );
              },
              capture,
            );
          }
        }
      });
      // For every tab a spec opens; a spec's own mock of a tab comes first.
      await mockApi(context, 'me', () => envelope(SUPER_ADMIN));
      await mockApi(page, 'auth/refresh', () => failure(401, 'REFRESH_TOKEN_INVALID'), 401);
      await use();
      if (info.status !== info.expectedStatus) {
        const state = await page
          .evaluate(() => {
            const input = document.querySelector<HTMLInputElement>('input[type="email"]');
            const button = document.querySelector<HTMLButtonElement>('button[type="submit"]');
            const box = button?.getBoundingClientRect();
            const hit = box && document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return JSON.stringify({
              url: location.href,
              email: input?.value,
              invalid: input?.getAttribute('aria-invalid'),
              busy: button?.getAttribute('aria-busy'),
              box,
              hit: hit?.outerHTML.slice(0, 120),
              active: document.activeElement?.outerHTML.slice(0, 120),
              text: document.body.innerText.slice(0, 600),
            });
          })
          .catch((e: Error) => e.message);
        console.log(
          `TRACE ${info.titlePath.join(' > ')} #${info.repeatEachIndex}\nSTATE ${state}\n${log.join('\n')}\nEND TRACE`,
        );
      }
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
