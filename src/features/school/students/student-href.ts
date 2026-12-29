import type { Route } from 'next';

export const studentHref = (id: string) => `/school/students/view?id=${id}` as Route;

/** A page of one Institution opened from its list, which remembers the list's search, filters and page. */
function fromList(path: 'new' | 'import', institutionId: string, listQuery: string) {
  const query = new URLSearchParams(listQuery);
  query.set('institution', institutionId);
  return `/school/students/${path}?${query}` as Route;
}

export const newStudentHref = (institutionId: string, listQuery: string) =>
  fromList('new', institutionId, listQuery);

export const importStudentsHref = (institutionId: string, listQuery: string) =>
  fromList('import', institutionId, listQuery);

/** The list as it was when a page was opened from it. */
export function backToStudentsHref(pageQuery: string) {
  const query = new URLSearchParams(pageQuery);
  query.delete('institution');
  return (query.size > 0 ? `/school/students?${query}` : '/school/students') as Route;
}

export const editStudentHref = (id: string) => `/school/students/edit?id=${id}` as Route;
