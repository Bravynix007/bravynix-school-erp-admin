import type { Metadata } from 'next';
import { EventScreen } from '@/features/school/events/event-screen';

export const metadata: Metadata = { title: 'Events' };

export default function Page() {
  return <EventScreen />;
}
