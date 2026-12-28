// Copies the words the school pages use from the phone app's language files into `src/words/generated`, so both
// always say the same thing (PRD 6.5). It runs before `dev`, `build`, `typecheck` and the tests (package.json).
//
// The app's files are read from its main branch. `APP_WORDS_REF` names another branch or commit, and `APP_WORDS_DIR`
// a folder that already holds them, such as `../bravynix-school-erp-app/lib/l10n/arb`.
//
// Anything wrong stops the build here, never a page (src/words/compile.ts).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildWords } from '../src/words/compile.ts';
import { APP_WORDS, WORD_LANGUAGES } from '../src/words/keys.ts';

const OUT = 'src/words/generated';
const APP_FILES = 'https://raw.githubusercontent.com/Bravynix007/bravynix-school-erp-app';

async function appFile(language) {
  const name = `app_${language}.arb`;
  const folder = process.env.APP_WORDS_DIR;
  if (folder) return JSON.parse(await readFile(join(folder, name), 'utf8'));
  const address = `${APP_FILES}/${process.env.APP_WORDS_REF ?? 'main'}/lib/l10n/arb/${name}`;
  const response = await fetch(address, { signal: AbortSignal.timeout(30_000) }).catch((error) => {
    throw new Error(`Could not read ${address}. Set APP_WORDS_DIR to the app's lib/l10n/arb folder.`, {
      cause: error,
    });
  });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return response.json();
}

const files = await Promise.all(
  WORD_LANGUAGES.map(async (language) => ({
    language,
    app: await appFile(language),
    web: JSON.parse(await readFile(join('src/words/web', `${language}.json`), 'utf8')),
  })),
);
const { dictionaries, params } = buildWords(files, APP_WORDS);
await mkdir(OUT, { recursive: true });
await Promise.all([
  ...Object.entries(dictionaries).map(([language, words]) =>
    writeFile(join(OUT, `${language}.json`), `${JSON.stringify(words)}\n`),
  ),
  writeFile(join(OUT, 'params.ts'), params),
]);
