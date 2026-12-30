import type { Metadata } from 'next';
import { ChecklistsScreen } from '@/features/school/checklists/checklists-screen';

export const metadata: Metadata = { title: 'My Checklists' };

export default function Page() {
  return <ChecklistsScreen />;
}
