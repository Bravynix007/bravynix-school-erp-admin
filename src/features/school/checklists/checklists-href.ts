import type { Route } from 'next';

export const checklistHref = (id: string) => `/school/checklists/view?id=${encodeURIComponent(id)}` as Route;
