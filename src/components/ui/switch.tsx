'use client';

import { cn } from '@/lib/cn';

/** An on/off setting that takes effect at once: a switch, not a checkbox. */
export function Switch({
  checked,
  onChange,
  label,
  hideLabel,
  shortLabel,
  describedBy,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** Keep the label for assistive technology and a tooltip only. */
  hideLabel?: boolean;
  /** A shorter visible label for narrow screens. It must be part of `label`'s words, so the name contains the visible text. */
  shortLabel?: string;
  /** The ID of a sentence that says what the setting does. */
  describedBy?: string;
  /** While a change is saved. It keeps the keyboard's place and ignores presses. */
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={hideLabel ? label : undefined}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      title={hideLabel ? label : undefined}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-md text-label text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-block h-5 w-9 shrink-0 rounded-full border transition-colors',
          checked ? 'border-primary bg-primary' : 'border-field bg-surface',
          // Forced colours drop backgrounds: use system colours so on and off still differ.
          'forced-colors:border-[ButtonText]',
          checked ? 'forced-colors:bg-[Highlight]' : 'forced-colors:bg-[Canvas]',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-3.5 rounded-full transition-all',
            checked
              ? 'left-[1.1rem] bg-on-primary forced-colors:bg-[HighlightText]'
              : 'left-0.5 bg-ink-secondary forced-colors:bg-[ButtonText]',
          )}
        />
      </span>
      {hideLabel ? null : shortLabel ? (
        <>
          <span className="max-lg:hidden">{label}</span>
          <span aria-hidden="true" className="lg:hidden">
            {shortLabel}
          </span>
          <span className="sr-only lg:hidden">{label}</span>
        </>
      ) : (
        label
      )}
    </button>
  );
}
