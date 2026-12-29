'use client';

import { ImportScreen } from '../imports/import-screen';
import { STAFF_IMPORT } from './staff-import';

/** School setup → Teachers / Staff → Upload from a file. */
export function StaffImportScreen() {
  return <ImportScreen kind={STAFF_IMPORT} />;
}
