import type { Metadata } from 'next';
import { EventEditScreen } from '@/features/school/events/event-edit-screen';

export const metadata: Metadata = { title: 'Edit event' };

export default function Page() {
  return <EventEditScreen />;
}
