import type { Route } from 'next';
import { backToList, fromList } from '../list-href';

/** The form that adds a structure, which starts on the year, class and section the list is narrowed to. */
export const newFeeStructureHref = (institutionId: string, listQuery: string) =>
  fromList('/school/fees/new', institutionId, listQuery);

export function editFeeStructureHref(institutionId: string, structureId: string, listQuery: string): Route {
  const query = new URLSearchParams(listQuery);
  query.set('id', structureId);
  return fromList('/school/fees/edit', institutionId, query.toString());
}

/** The list as it was when a form was opened from it. */
export function backToFeesHref(pageQuery: string) {
  const query = new URLSearchParams(pageQuery);
  query.delete('id');
  return backToList('/school/fees', query.toString());
}
