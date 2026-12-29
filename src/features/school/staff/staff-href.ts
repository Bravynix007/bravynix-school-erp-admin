import type { Route } from 'next';
import { backToList, fromList } from '../list-href';

export const staffMemberHref = (id: string) => `/school/staff/view?id=${encodeURIComponent(id)}` as Route;

export const editStaffHref = (id: string) => `/school/staff/edit?id=${encodeURIComponent(id)}` as Route;

/** The page that adds a staff member to one Institution. */
export const newStaffHref = (institutionId: string, listQuery: string) =>
  fromList('/school/staff/new', institutionId, listQuery);

/** The page that adds the staff of a file to one Institution. */
export const importStaffHref = (institutionId: string, listQuery: string) =>
  fromList('/school/staff/import', institutionId, listQuery);

/** The list as it was when a page was opened from it. */
export const backToStaffHref = (pageQuery: string) => backToList('/school/staff', pageQuery);
