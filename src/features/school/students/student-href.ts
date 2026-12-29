import type { Route } from 'next';

export const studentHref = (id: string) => `/school/students/view?id=${id}` as Route;
