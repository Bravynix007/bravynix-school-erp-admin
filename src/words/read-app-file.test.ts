import { afterEach, describe, expect, it, vi } from 'vitest';
import { readAppFile } from './read-app-file';

const ADDRESS = 'https://files.test/app_en.arb';
const words = () => new Response('{"loading":"Loading"}');
const status = (code: number) => new Response('', { status: code });

const pause = vi.fn(async () => {});

/** `fetch` answering in turn with each of `answers`; an Error is a call that never got an answer. */
function answering(...answers: (Response | Error)[]) {
  const fetch = vi.fn();
  for (const answer of answers) {
    if (answer instanceof Error) fetch.mockRejectedValueOnce(answer);
    else fetch.mockResolvedValueOnce(answer);
  }
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  pause.mockClear();
});

describe('readAppFile', () => {
  it.each([
    ['a server fault', status(503)],
    ['too many calls', status(429)],
    ['no answer', new TypeError('fetch failed')],
    ['an answer cut short', new Response('{"load')],
  ])('asks again after %s', async (_, first) => {
    const fetch = answering(first, words());
    await expect(readAppFile(ADDRESS, pause)).resolves.toEqual({ loading: 'Loading' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(pause).toHaveBeenCalledWith(2000);
  });

  it('gives up after three tries, waiting longer each time', async () => {
    const fetch = answering(status(503), status(502), status(503));
    await expect(readAppFile(ADDRESS, pause)).rejects.toThrow(`${ADDRESS} answered 503`);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(pause.mock.calls).toEqual([[2000], [4000]]);
  });

  it('says where else the files can come from when none can be reached', async () => {
    answering(new TypeError('a'), new TypeError('b'), new TypeError('c'));
    await expect(readAppFile(ADDRESS, pause)).rejects.toThrow(/could not be read\. APP_WORDS_DIR/);
  });

  it('does not ask again for a file that is not there', async () => {
    const fetch = answering(status(404));
    await expect(readAppFile(ADDRESS, pause)).rejects.toThrow('answered 404');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
