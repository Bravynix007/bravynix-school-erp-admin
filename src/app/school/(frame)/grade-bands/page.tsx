import type { Metadata } from 'next';
import { GradeBandsScreen } from '@/features/school/grade-bands/grade-bands-screen';

export const metadata: Metadata = { title: 'Grade bands' };

export default function Page() {
  return <GradeBandsScreen />;
}
