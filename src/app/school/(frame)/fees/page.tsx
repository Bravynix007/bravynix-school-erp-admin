import type { Metadata } from 'next';
import { FeesScreen } from '@/features/school/fees/fees-screen';

export const metadata: Metadata = { title: 'Manage Fees' };

export default function Page() {
  return <FeesScreen />;
}
