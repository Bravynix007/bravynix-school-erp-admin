import type { Metadata } from 'next';
import { EventsScreen } from '@/features/school/events/events-screen';

export const metadata: Metadata = { title: 'Events' };

export default function Page() {
  return <EventsScreen />;
}
