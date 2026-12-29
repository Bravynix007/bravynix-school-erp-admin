/**
 * A message as `scripts/words.mjs` leaves it: plain text, or the text with its values and plural or choice branches.
 * Drawn the way the phone app draws it, so the same message reads the same on both.
 */
export type Part =
  | string
  | { arg: string }
  | { plural: string; options: Record<string, Part[]> }
  | { select: string; options: Record<string, Part[]> };

export type Message = string | Part[];

export type Values = Record<string, string | number>;

/** The branch of a plural for `count`. An exact `=n` comes first, then the language's own form. */
function pluralBranch(options: Record<string, Part[]>, count: number, language: string): Part[] {
  const category = new Intl.PluralRules(language).select(count);
  // The app's `=0`, `=1` and `=2` also stand for the language's zero, one and two forms; in Hindi and Kannada,
  // "one" covers 0.
  const exact = { zero: '=0', one: '=1', two: '=2', few: '', many: '', other: '' }[category];
  return options[`=${count}`] ?? options[category] ?? options[exact] ?? options.other!;
}

export function formatMessage(message: Message, values: Values, language: string): string {
  if (typeof message === 'string') return message;
  return message
    .map((part) => {
      if (typeof part === 'string') return part;
      if ('arg' in part) return String(values[part.arg]);
      const branch =
        'plural' in part
          ? pluralBranch(part.options, Number(values[part.plural]), language)
          : (part.options[String(values[part.select])] ?? part.options.other!);
      return formatMessage(branch, values, language);
    })
    .join('');
}
