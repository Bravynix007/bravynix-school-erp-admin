import type { Metadata } from 'next';
import { StaffEditScreen } from '@/features/school/staff/staff-edit-screen';

export const metadata: Metadata = { title: 'Edit staff' };

export default function Page() {
  return <StaffEditScreen />;
}
