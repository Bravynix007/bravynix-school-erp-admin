import type { Route } from 'next';

export const institutionHref = (id: string) => `/school/institutions/view?id=${id}` as Route;

export const editInstitutionHref = (id: string) => `/school/institutions/edit?id=${id}` as Route;
