import type { Metadata } from 'next';
import { AcademicYearsScreen } from '@/features/school/academic-years/academic-years-screen';

export const metadata: Metadata = { title: 'Academic years' };

export default function Page() {
  return <AcademicYearsScreen />;
}
