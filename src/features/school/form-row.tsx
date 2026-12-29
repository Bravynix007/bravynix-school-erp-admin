'use client';

import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Button } from '@/components/ui/button';

/**
 * One row of a list in a form, such as a guardian or a degree, under a heading that says which. Its fields stand two
 * to a row. A row just added gets the keyboard, in its first field.
 */
export function FormRow({
  title,
  takeFocus,
  children,
}: {
  title: string;
  takeFocus: boolean;
  children: ReactNode;
}) {
  const row = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (takeFocus) row.current?.querySelector<HTMLElement>('input, select')?.focus();
  }, [takeFocus]);
  return (
    <fieldset
      ref={row}
      className="min-w-0 border-t border-line-subtle pt-4 first-of-type:border-t-0 first-of-type:pt-0 sm:col-span-2"
    >
      <legend className="float-left mb-4 w-full text-body font-semibold">{title}</legend>
      <div className="clear-left grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Adds a row to a list. It takes no press once the list holds as many as it may. */
export function AddRow({
  ref,
  label,
  full,
  onAdd,
}: {
  ref: Ref<HTMLButtonElement>;
  label: string;
  full: boolean;
  onAdd: () => void;
}) {
  return (
    <div className="sm:col-span-2">
      <Button ref={ref} variant="secondary" aria-disabled={full || undefined} onClick={onAdd}>
        {label}
      </Button>
    </div>
  );
}
