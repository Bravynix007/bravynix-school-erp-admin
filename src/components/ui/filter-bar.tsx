'use client';

import { useRef } from 'react';
import { IconSearch, IconX } from '@tabler/icons-react';
import { cn } from '@/lib/cn';
import { useSearchShortcut } from '@/lib/hooks/use-search-shortcut';
import { useShortcutsEnabled } from '@/lib/shortcuts';
import { Button } from './button';
import type { SelectOption } from './select';
import { TextField } from './text-field';

export interface FilterDef {
  key: string;
  /** "Status"; also the first, empty row of the list. */
  label: string;
  options: SelectOption[];
  /** "" means no filter. */
  value: string;
  onChange: (value: string) => void;
}

/** The words of {@link FilterBar}, for a page that is not in English. */
export interface FilterBarLabels {
  clear: string;
  applied: string;
  remove: (filter: string, value: string) => string;
}

const IN_ENGLISH: FilterBarLabels = {
  clear: 'Clear',
  applied: 'Applied filters',
  remove: (filter, value) => `Remove filter ${filter}: ${value}`,
};

/** A list the API can search gives all of the search props; a list it cannot search gives none of them. */
type SearchProps =
  | {
      searchLabel: string;
      searchPlaceholder?: string;
      search: string;
      onSearchChange: (value: string) => void;
    }
  | {
      searchLabel?: undefined;
      searchPlaceholder?: undefined;
      search?: undefined;
      onSearchChange?: undefined;
    };

/**
 * Above a table: search (320 px, press "/" to jump to it), filter chips,
 * applied filters as removable chips, Clear, and the result count at right
 * (DESIGN.md 9). The count is a polite live region so a filtered list is announced.
 */
export function FilterBar({
  searchLabel,
  searchPlaceholder,
  search,
  onSearchChange,
  filters,
  countLabel,
  labels = IN_ENGLISH,
}: SearchProps & {
  filters: FilterDef[];
  /** "142 Institutions". */
  countLabel: string;
  labels?: FilterBarLabels;
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  /** Where focus goes when the control that had it disappears: the search box, or the first filter without one. */
  const focusBar = () => (searchRef.current ?? barRef.current?.querySelector('select'))?.focus();

  useSearchShortcut(searchRef);
  const shortcuts = useShortcutsEnabled();

  const applied = filters
    .filter((f) => f.value !== '')
    .map((f) => ({ filter: f, text: f.options.find((o) => o.value === f.value)?.label ?? f.value }));
  const anyApplied = applied.length > 0 || (search ?? '') !== '';

  function clear() {
    onSearchChange?.('');
    for (const f of filters) f.onChange('');
    // The Clear button disappears with the filters, so focus moves to the search box (WCAG 2.4.3).
    focusBar();
  }

  return (
    <div className="mb-3 flex flex-col gap-3">
      <div ref={barRef} className="flex flex-wrap items-center gap-2">
        {onSearchChange ? (
          <TextField
            ref={searchRef}
            label={searchLabel}
            hideLabel
            type="search"
            // The API refuses a search of more than 100 characters (API design 13.1).
            maxLength={100}
            placeholder={searchPlaceholder ?? (shortcuts ? `${searchLabel} (press /)` : searchLabel)}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            prefix={<IconSearch size={16} aria-hidden="true" />}
            className="w-full md:w-80"
          />
        ) : null}
        {filters.map((f) => (
          <label
            key={f.key}
            className={cn(
              // A select is as wide as its longest choice: never wider than the row, with the chosen one cut to fit.
              'relative inline-flex h-10 max-w-full min-w-0 items-center rounded-md border bg-surface text-label font-medium text-ink',
              'focus-within:border-focus focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus',
              f.value ? 'border-primary' : 'border-field hover:border-ink-secondary',
            )}
          >
            <select
              aria-label={f.label}
              value={f.value}
              onChange={(event) => f.onChange(event.target.value)}
              className="h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-md bg-transparent pr-3 pl-3 outline-none"
            >
              <option value="">{f.label}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        {anyApplied ? (
          <Button variant="tertiary" size="sm" onClick={clear}>
            {labels.clear}
          </Button>
        ) : null}
        <p role="status" className="ml-auto text-caption text-ink-secondary tabular">
          {countLabel}
        </p>
      </div>
      {applied.length > 0 ? (
        <ul aria-label={labels.applied} className="flex flex-wrap gap-2">
          {applied.map(({ filter, text }) => (
            <li key={filter.key} className="max-w-full min-w-0">
              <button
                type="button"
                onClick={() => {
                  filter.onChange('');
                  // This chip goes away; keep focus in the bar instead of dropping it to the page.
                  focusBar();
                }}
                aria-label={labels.remove(filter.label, text)}
                className="inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-2xl bg-primary-tint px-3 py-1 text-left text-caption font-medium text-primary hover:brightness-95"
              >
                <span className="min-w-0 wrap-anywhere">
                  {filter.label}: {text}
                </span>
                <IconX size={12} aria-hidden="true" className="shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
