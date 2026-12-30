import type { Metadata } from 'next';
import { MarksVerifyScreen } from '@/features/school/exams/marks-verify-screen';

export const metadata: Metadata = { title: 'Marks to verify' };

export default function MarksVerifyPage() {
  return <MarksVerifyScreen />;
}
