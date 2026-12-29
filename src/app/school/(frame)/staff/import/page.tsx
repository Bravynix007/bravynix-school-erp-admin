import type { Metadata } from 'next';
import { StaffImportScreen } from '@/features/school/staff/staff-import-screen';

export const metadata: Metadata = { title: 'Upload staff' };

export default function Page() {
  return <StaffImportScreen />;
}
