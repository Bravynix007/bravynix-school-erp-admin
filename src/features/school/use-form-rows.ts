'use client';

import { useRef, useState } from 'react';
import type { Bound } from './person-fields';

/**
 * The rows of one list in a form: guardians, degrees or contacts. The API names a row by its place among those the last
 * save sent, such as `guardians[1].firstName`, and rows are added and removed afterwards, so each keeps a key of its own
 * and a refusal stays with the row it was about.
 */
export function useFormRows<R extends { key: number }>({
  list,
  rows,
  onChange,
  form,
}: {
  /** What the API calls the list. */
  list: string;
  rows: R[];
  onChange: (change: (rows: R[]) => R[]) => void;
  form: { errorOf: (field: string) => string | undefined; edit: (...fields: string[]) => void };
}) {
  // The rows the last save sent, in the order it sent them.
  const [sent, setSent] = useState<number[]>([]);
  const [added, setAdded] = useState<number | null>(null);
  // The rows a form starts with take the keys from 0.
  const nextKey = useRef(rows.length);
  const addButton = useRef<HTMLButtonElement>(null);

  /** What the API called a row in the last save; undefined for one it was not sent. */
  const path = (row: R) => {
    const at = sent.indexOf(row.key);
    return at < 0 ? undefined : `${list}[${at}]`;
  };
  const errorOf = (row: R, name: string) => {
    const of = path(row);
    return of ? form.errorOf(`${of}.${name}`) : undefined;
  };
  const change = (key: number, patch: Partial<R>) =>
    onChange((held) => held.map((one) => (one.key === key ? { ...one, ...patch } : one)));

  const held = {
    /** The key of the row added last. */
    added,
    change,
    errorOf,
    add(make: (key: number) => R) {
      const key = nextKey.current++;
      setAdded(key);
      onChange((held) => [...held, make(key)]);
    },
    /** `tidy` says what becomes of the rows left. */
    remove(key: number, tidy: (left: R[]) => R[] = (left) => left) {
      onChange((held) => tidy(held.filter((one) => one.key !== key)));
      // The button that was pressed goes with the row.
      addButton.current?.focus();
    },
    /** Binds the text fields of one row; `name` is what the API calls the field, where it differs. */
    field:
      (row: R) =>
      (key: keyof R & string, name: string = key): Bound => ({
        value: row[key] as string,
        // The API can refuse a phone as a whole; that is said under the number.
        error: errorOf(row, name) ?? (name === 'phone.number' ? errorOf(row, 'phone') : undefined),
        onChange: (event) => {
          change(row.key, { [key]: event.target.value } as Partial<R>);
          const of = path(row);
          if (of) form.edit(`${of}.${name}`, `${of}.phone`);
        },
      }),
    /** Called as the form is sent. */
    markSent: () => setSent(rows.map((one) => one.key)),
    /** Every field of the rows sent that the form can show an error under. */
    sentFields: (names: string[]) =>
      sent.flatMap((_, index) => names.map((name) => `${list}[${index}].${name}`)),
  };
  // The second goes on the button that adds a row.
  return [held, addButton] as const;
}
