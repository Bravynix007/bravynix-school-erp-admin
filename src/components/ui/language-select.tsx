'use client';

import { LANGUAGE_NAMES, type WordLanguage } from '@/words/language';
import { WORD_LANGUAGES } from '@/words/keys';

/**
 * The languages the school pages have their words in, each named in its own script (so a person who cannot read the
 * current one can still find theirs). The picker only reports the choice.
 */
export function LanguageSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: WordLanguage;
  onChange: (value: WordLanguage) => void;
  /** The name of the control, in the language of the page. */
  label: string;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as WordLanguage)}
      className="h-9 cursor-pointer rounded-md border border-field bg-surface px-2 text-label text-ink hover:border-ink-secondary disabled:cursor-not-allowed disabled:text-disabled"
    >
      {WORD_LANGUAGES.map((code) => (
        <option key={code} value={code} lang={code}>
          {LANGUAGE_NAMES[code]}
        </option>
      ))}
    </select>
  );
}
