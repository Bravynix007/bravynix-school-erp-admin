import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as LanguageModule from './language';

let language: typeof LanguageModule;

function browserSpeaks(...tags: string[]) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(tags);
}

/** A fresh page load: nothing set on the page, and what the browser remembers stays. */
async function load() {
  vi.resetModules();
  language = await import('./language');
}

describe('the language of the sign-in and school pages', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    await load();
  });

  it("starts from the browser's first language the website has, else English", () => {
    browserSpeaks('ta-IN', 'kn-IN', 'en-IN');
    expect(language.readLanguage()).toBe('kn');
    browserSpeaks('fr');
    expect(language.readLanguage()).toBe('en');
  });

  it('remembers a choice over the browser', async () => {
    browserSpeaks('en-IN');
    language.setLanguage('te');
    await load();
    expect(language.readLanguage()).toBe('te');
  });

  it('shows English for a language of an account that the website has no words in', () => {
    language.setLanguage('ml');
    expect(language.readLanguage()).toBe('en');
  });

  it('works where the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    language.setLanguage('hi');
    expect(language.readLanguage()).toBe('hi');
  });

  it('notes what a person signed in with, once', () => {
    browserSpeaks('en-IN');
    language.pickLanguage('hi');
    language.noteSignIn();
    expect(language.takeSignIn()).toEqual({ shown: 'hi', picked: true, remembered: true });
    expect(language.takeSignIn()).toBeNull();
    // The pick was for that sign-in.
    language.noteSignIn();
    expect(language.takeSignIn()).toMatchObject({ picked: false });
  });

  it.each([
    ['a pick on the sign-in page', { shown: 'hi', picked: true, remembered: true }, 'kn', true],
    ['English picked there', { shown: 'en', picked: true, remembered: true }, 'hi', true],
    ['what the account already holds', { shown: 'hi', picked: true, remembered: true }, 'hi', false],
    [
      "the browser's own language, for a new account",
      { shown: 'hi', picked: false, remembered: false },
      'en',
      true,
    ],
    [
      'a remembered one, which may be another person’s',
      { shown: 'hi', picked: false, remembered: true },
      'en',
      false,
    ],
    ['an account that chose a language', { shown: 'hi', picked: false, remembered: false }, 'kn', false],
  ] as const)('saves to the account: %s', (_, noted, account, takes) => {
    expect(language.accountTakesShown(noted, account)).toBe(takes);
  });
});
