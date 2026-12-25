/** A ref callback that scrolls to what has just appeared, such as a banner above a long form. */
export const reveal = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });
