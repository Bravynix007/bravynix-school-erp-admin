/**
 * A `ref` for the first field of a dialog whose choices are read after it opens, with the keyboard already on Cancel:
 * the field takes the keyboard when it arrives.
 */
export function focusOnArrival(node: HTMLElement | null) {
  node?.focus();
}
