import type { Metadata } from 'next';
import { SettingsPage } from '@/features/school/notifications/settings-page';

export const metadata: Metadata = { title: 'Notification settings' };

export default function Page() {
  return <SettingsPage />;
}
