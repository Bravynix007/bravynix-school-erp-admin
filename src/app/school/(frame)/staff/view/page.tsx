import type { Metadata } from 'next';
import { StaffMemberScreen } from '@/features/school/staff/staff-member-screen';

export const metadata: Metadata = { title: 'Staff member' };

export default function Page() {
  return <StaffMemberScreen />;
}
