import type { Metadata } from 'next';
import { OwnRecordScreen } from '@/features/school/staff/own-record-screen';

export const metadata: Metadata = { title: 'My details' };

export default function Page() {
  return <OwnRecordScreen />;
}
