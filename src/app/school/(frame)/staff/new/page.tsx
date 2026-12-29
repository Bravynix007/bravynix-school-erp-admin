import type { Metadata } from 'next';
import { StaffAddScreen } from '@/features/school/staff/staff-add-screen';

export const metadata: Metadata = { title: 'Add staff' };

export default function Page() {
  return <StaffAddScreen />;
}
