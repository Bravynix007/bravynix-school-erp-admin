import type { Route } from 'next';

/** A page of one Institution opened from its list, which remembers the list's search, filters and page. */
export function fromList(path: string, institutionId: string, listQuery: string) {
  const query = new URLSearchParams(listQuery);
  query.set('institution', institutionId);
  return `${path}?${query}` as Route;
}

/** The list at `path` as it was when a page was opened from it. */
export function backToList(path: string, pageQuery: string) {
  const query = new URLSearchParams(pageQuery);
  query.delete('institution');
  return (query.size > 0 ? `${path}?${query}` : path) as Route;
}
