import type { Route } from 'next';

export const noteHref = (id: string) => `/school/notes/view?id=${encodeURIComponent(id)}` as Route;

export const noteEditHref = (id: string) => `/school/notes/edit?id=${encodeURIComponent(id)}` as Route;
