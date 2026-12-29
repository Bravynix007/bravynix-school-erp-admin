import type { Metadata } from 'next';
import { TimeSlotsScreen } from '@/features/school/time-slots/time-slots-screen';

export const metadata: Metadata = { title: 'Period timings' };

export default function Page() {
  return <TimeSlotsScreen />;
}
