import type { Metadata } from 'next';
import { AppUpdatesPage } from '@/features/app-updates/app-updates-page';

export const metadata: Metadata = { title: 'App updates' };

export default function Page() {
  return <AppUpdatesPage />;
}
