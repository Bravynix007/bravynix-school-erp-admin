import type { ImportKind } from '../imports/types';
import { STAFF_KEY } from './use-staff';

/** The staff of a CSV file (IMP-02, IMP-05). Its columns are the server's, in the sample's order. */
export const STAFF_IMPORT: ImportKind = {
  type: 2,
  template: 'staff',
  title: 'importStaffTitle',
  list: '/school/staff',
  listTitle: 'staffTitle',
  forYear: false,
  columns: [
    { name: 'Name', required: true, help: 'importColStaffName' },
    { name: 'Email', required: true, help: 'importColEmail' },
    { name: 'Phone', required: true, help: 'importColPhone' },
    { name: 'Category', required: true, help: 'importColCategory' },
    { name: 'Designation', required: false, help: 'importColDesignation' },
    { name: 'EmployeeID', required: false, help: 'importColEmployeeId' },
    { name: 'Gender', required: false, help: 'importColGender' },
    { name: 'JoiningDate', required: false, help: 'importColJoiningDate' },
    { name: 'EmploymentType', required: false, help: 'importColEmploymentType' },
  ],
  addingTitle: 'importAddingStaffTitle',
  leave: 'importStaffLeave',
  addAll: (t, count) => t('importAddStaff', { count }),
  done: (t, imported, skipped) => t('importStaffDone', { imported, skipped }),
  stopped: (t, imported, skipped) => t('importStaffStopped', { imported, skipped }),
  changes: [STAFF_KEY],
};
