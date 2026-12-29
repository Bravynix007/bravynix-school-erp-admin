'use client';

import { ImportScreen } from '../imports/import-screen';
import { STUDENT_IMPORT } from './student-import';

/** School setup → Students → Upload from a file. */
export function StudentImportScreen() {
  return <ImportScreen kind={STUDENT_IMPORT} />;
}
