import type { Route } from 'next';

export const studentHref = (id: string) => `/school/students/view?id=${id}` as Route;

export const newStudentHref = (institutionId: string) =>
  `/school/students/new?institution=${institutionId}` as Route;

export const editStudentHref = (id: string) => `/school/students/edit?id=${id}` as Route;
