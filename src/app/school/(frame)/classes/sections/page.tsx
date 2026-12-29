import type { Metadata } from 'next';
import { SectionsScreen } from '@/features/school/sections/sections-screen';

export const metadata: Metadata = { title: 'Sections' };

export default function Page() {
  return <SectionsScreen />;
}
