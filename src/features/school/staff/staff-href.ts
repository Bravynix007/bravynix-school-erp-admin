import type { Route } from 'next';

export const staffMemberHref = (id: string) => `/school/staff/view?id=${encodeURIComponent(id)}` as Route;
