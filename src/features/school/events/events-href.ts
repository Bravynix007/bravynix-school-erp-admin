import type { Route } from 'next';

export const eventHref = (id: string) => `/school/events/view?id=${encodeURIComponent(id)}` as Route;

export const eventEditHref = (id: string) => `/school/events/edit?id=${encodeURIComponent(id)}` as Route;

/** The page that adds an event, which remembers the month and filter the list was on. */
export const eventAddHref = (listQuery: string) =>
  (listQuery ? `/school/events/add?${listQuery}` : '/school/events/add') as Route;

/** The list on the month of a day, `YYYY-MM-DD`. */
export const eventsMonthHref = (day: string) => `/school/events?month=${day.slice(0, 7)}` as Route;
