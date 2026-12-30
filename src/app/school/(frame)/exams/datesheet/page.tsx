import type { Metadata } from 'next';
import { DatesheetScreen } from '@/features/school/exams/datesheet-screen';

export const metadata: Metadata = { title: 'Datesheet' };

export default function DatesheetPage() {
  return <DatesheetScreen />;
}
