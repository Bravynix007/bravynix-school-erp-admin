/**
 * How `scripts/words.mjs` reads one of the app's language files from its public repository. A build, and so a deploy,
 * must not fail on one passing fault. Node runs this file as it is, so it has no imports.
 */
const ATTEMPTS = 3;

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function readAppFile(address: string, pause = wait): Promise<Record<string, unknown>> {
  for (let attempt = 1; ; attempt += 1) {
    let status: number | undefined;
    let cause: unknown;
    try {
      const response = await fetch(address, { signal: AbortSignal.timeout(30_000) });
      status = response.status;
      if (response.ok) return (await response.json()) as Record<string, unknown>;
    } catch (error) {
      cause = error;
    }
    // A refusal such as 404 does not change by asking again.
    const refused = status !== undefined && status >= 300 && status < 500 && status !== 429;
    if (refused || attempt === ATTEMPTS) {
      const what = status !== undefined && cause === undefined ? `answered ${status}` : 'could not be read';
      throw new Error(`${address} ${what}. APP_WORDS_DIR can name the app's lib/l10n/arb folder instead.`, {
        cause,
      });
    }
    await pause(attempt * 2000);
  }
}
