import type { Metadata } from 'next';
import { RegisterScreen } from '@/features/school/attendance/register-screen';

export const metadata: Metadata = { title: 'Attendance' };

export default function Page() {
  return <RegisterScreen />;
}
