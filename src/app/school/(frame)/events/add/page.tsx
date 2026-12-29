import type { Metadata } from 'next';
import { EventAddScreen } from '@/features/school/events/event-add-screen';

export const metadata: Metadata = { title: 'Add event' };

export default function Page() {
  return <EventAddScreen />;
}
