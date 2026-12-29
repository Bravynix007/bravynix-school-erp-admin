/**
 * What `scripts/words.mjs` does with the app's language files, apart from reading and writing them. Node runs this file
 * as it is, so it keeps to syntax that only needs its types removed.
 */
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import type { Message, Part } from './message';

export interface LanguageFiles {
  language: string;
  /** The app's `app_<language>.arb`. */
  app: Record<string, unknown>;
  /** The website's own words, `web/<language>.json`. */
  web: Record<string, unknown>;
}

export interface Words {
  dictionaries: Record<string, Record<string, Message>>;
  /** The TypeScript file that says which values each message asks for. */
  params: string;
}

type ValueType = 'string' | 'number' | 'string | number';

/** One message as the parts `message.ts` draws, and the values it asks for. */
function compileMessage(text: string, where: string) {
  const values = new Map<string, ValueType>();
  const parts = (nodes: MessageFormatElement[]): Part[] =>
    nodes.map((node): Part => {
      switch (node.type) {
        case TYPE.literal:
          return node.value;
        case TYPE.argument:
          if (!values.has(node.value)) values.set(node.value, 'string | number');
          return { arg: node.value };
        case TYPE.plural:
        case TYPE.select: {
          if (node.type === TYPE.plural && (node.offset || node.pluralType !== 'cardinal')) {
            throw new Error(`${where}: only plain cardinal plurals are supported`);
          }
          values.set(node.value, node.type === TYPE.plural ? 'number' : 'string');
          const options = Object.fromEntries(
            Object.entries(node.options).map(([name, option]) => [name, parts(option.value)]),
          );
          return node.type === TYPE.plural
            ? { plural: node.value, options }
            : { select: node.value, options };
        }
        case TYPE.pound:
          // The app draws `#` as it is written.
          return '#';
        default:
          throw new Error(`${where}: numbers, dates and tags are not supported`);
      }
    });
  // The app takes apostrophes as written (l10n.yaml sets no escaping); ICU would read some of them as quoting.
  const message = parts(parse(text.replaceAll("'", "''"), { ignoreTag: true, requiresOtherClause: true }));
  const plain = message.every((part) => typeof part === 'string');
  return { message: plain ? message.join('') : message, values };
}

/**
 * The dictionaries of every language, English first. Throws on anything that would show wrongly on a page: a word the
 * app no longer has, a translation that is missing or names a value English does not, or a message it cannot read.
 */
export function buildWords(files: LanguageFiles[], appKeys: readonly string[]): Words {
  const english = files[0]!;
  const webKeys = Object.keys(english.web);
  const keys = [...appKeys, ...webKeys];
  const repeated = keys.filter((key, index) => keys.indexOf(key) !== index);
  if (repeated.length > 0) throw new Error(`Listed twice: ${repeated.join(', ')}`);

  const asked = new Map<string, Map<string, ValueType>>();
  const dictionaries: Words['dictionaries'] = {};
  for (const { language, app, web } of files) {
    const extra = Object.keys(web).filter((key) => !webKeys.includes(key));
    if (extra.length > 0) {
      throw new Error(`web/${language}.json has words English does not: ${extra.join(', ')}`);
    }
    const words: Record<string, Message> = {};
    for (const key of keys) {
      const where = `${language} ${key}`;
      const text = webKeys.includes(key) ? web[key] : app[key];
      if (typeof text !== 'string' || text === '') throw new Error(`${where}: no such message`);
      const { message, values } = compileMessage(text, where);
      words[key] = message;
      if (language === english.language) {
        asked.set(key, values);
        continue;
      }
      const unknown = [...values.keys()].filter((name) => !asked.get(key)!.has(name));
      if (unknown.length > 0) throw new Error(`${where}: English has no value ${unknown.join(', ')}`);
    }
    dictionaries[language] = words;
  }

  const lines = [...asked]
    .filter(([, values]) => values.size > 0)
    .map(
      ([key, values]) => `  ${key}: { ${[...values].map(([name, type]) => `${name}: ${type}`).join('; ')} };`,
    );
  const params = `// Written by scripts/words.mjs. The values each message asks for.\nexport interface WordParams {\n${lines.join('\n')}\n}\n`;
  return { dictionaries, params };
}
