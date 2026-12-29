import type { Route } from 'next';

export const studentHref = (id: string) => `/school/students/view?id=${id}` as Route;

/** The add form, which remembers the search, filters and page of the list it was opened from. */
export function newStudentHref(institutionId: string, listQuery: string) {
  const query = new URLSearchParams(listQuery);
  query.set('institution', institutionId);
  return `/school/students/new?${query}` as Route;
}

/** The list as it was when the add form was opened from it. */
export function backToStudentsHref(addQuery: string) {
  const query = new URLSearchParams(addQuery);
  query.delete('institution');
  return (query.size > 0 ? `/school/students?${query}` : '/school/students') as Route;
}

export const editStudentHref = (id: string) => `/school/students/edit?id=${id}` as Route;
