import type { Route } from 'next';

export const eventHref = (id: string) => `/school/events/view?id=${encodeURIComponent(id)}` as Route;

/** The list on the month of a day, `YYYY-MM-DD`. */
export const eventsMonthHref = (day: string) => `/school/events?month=${day.slice(0, 7)}` as Route;
