import type { Metadata } from 'next';
import { InboxPage } from '@/features/school/notifications/inbox-page';

export const metadata: Metadata = { title: 'Notifications' };

export default function Page() {
  return <InboxPage />;
}
