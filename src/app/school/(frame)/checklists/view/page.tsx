import type { Metadata } from 'next';
import { ChecklistScreen } from '@/features/school/checklists/checklist-screen';

export const metadata: Metadata = { title: 'Checklist' };

export default function Page() {
  return <ChecklistScreen />;
}
