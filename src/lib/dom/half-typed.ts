/**
 * The date fields under `root` that hold only part of a date, each named by its input with `message`. The browser still
 * shows what was typed but gives no value for it, so without this it would be saved as no date.
 */
export function halfTypedDates(root: HTMLElement | null, message: string): Record<string, string> {
  const dates = root?.querySelectorAll<HTMLInputElement>('input[type="date"]') ?? [];
  return Object.fromEntries(
    [...dates].filter((input) => input.validity.badInput).map((input) => [input.name, message]),
  );
}
