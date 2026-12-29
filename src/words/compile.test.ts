import { describe, expect, it } from 'vitest';
import { buildWords, type LanguageFiles } from './compile';
import { formatMessage } from './message';

const files = (
  app: Record<string, string>,
  web: Record<string, string> = {},
  language = 'en',
): LanguageFiles => ({ language, app, web });

/** The one message `text`, drawn with `values` in `language`. */
function drawn(text: string, values: Record<string, string | number> = {}, language = 'en') {
  const { dictionaries } = buildWords([files({ key: text }, {}, language)], ['key']);
  return formatMessage(dictionaries[language]!.key!, values, language);
}

const attempts = '{count, plural, =1{{count} attempt} other{{count} attempts}} left.';

describe('buildWords', () => {
  it('keeps only the words the website names, and its own', () => {
    const { dictionaries } = buildWords(
      [files({ sendCode: 'Send code', unused: 'x' }, { webMenu: 'Menu' })],
      ['sendCode'],
    );
    expect(dictionaries.en).toEqual({ sendCode: 'Send code', webMenu: 'Menu' });
  });

  it('takes apostrophes and `#` as the app does', () => {
    expect(drawn("You can't send '{what}'", { what: 'this' })).toBe("You can't send 'this'");
    expect(drawn('{count, plural, other{# {count}}}', { count: 4 })).toBe('# 4');
  });

  it('picks a plural branch as the app does', () => {
    expect(drawn(attempts, { count: 1 })).toBe('1 attempt left.');
    expect(drawn(attempts, { count: 2 })).toBe('2 attempts left.');
    expect(drawn(attempts, { count: 0 })).toBe('0 attempts left.');
    // In Hindi "one" covers 0, and the app's =1 stands for "one".
    expect(drawn(attempts, { count: 0 }, 'hi')).toBe('0 attempt left.');
    expect(drawn('{n, plural, =0{none} =1{one} other{many}}', { n: 0 }, 'hi')).toBe('none');
  });

  it('picks a choice branch', () => {
    const text = '{who, select, owner{Owner} other{Someone}}';
    expect(drawn(text, { who: 'owner' })).toBe('Owner');
    expect(drawn(text, { who: 'x' })).toBe('Someone');
  });

  it('writes down which values each message asks for', () => {
    const { params } = buildWords(
      [files({ attempts, resendIn: 'Resend in {time}', plain: 'Plain' })],
      ['attempts', 'resendIn', 'plain'],
    );
    expect(params).toContain('  attempts: { count: number };\n  resendIn: { time: string | number };\n}');
  });

  it.each([
    ['a word the app no longer has', [files({})], ['gone'], 'en gone: no such message'],
    ['a missing translation', [files({ a: 'A' }), files({}, {}, 'hi')], ['a'], 'hi a: no such message'],
    [
      'a value English does not have',
      [files({ a: 'Hello {name}' }), files({ a: '{naam}' }, {}, 'hi')],
      ['a'],
      'hi a: English has no value naam',
    ],
    [
      'a web word English does not have',
      [files({}, { webA: 'A' }), files({}, { webA: 'A', webB: 'B' }, 'hi')],
      [],
      'web/hi.json has words English does not: webB',
    ],
    ['a word listed twice', [files({ a: 'A' })], ['a', 'a'], 'Listed twice: a'],
    [
      'a number format',
      [files({ a: '{n, number}' })],
      ['a'],
      'en a: numbers, dates and tags are not supported',
    ],
    [
      'an ordinal',
      [files({ a: '{n, selectordinal, other{x}}' })],
      ['a'],
      'en a: only plain cardinal plurals are supported',
    ],
  ])('stops the build on %s', (_, languages, keys, message) => {
    expect(() => buildWords(languages, keys)).toThrow(message);
  });
});
