import type { Metadata } from 'next';
import { ChecklistAddScreen } from '@/features/school/checklists/checklist-add-screen';

export const metadata: Metadata = { title: 'New checklist' };

export default function Page() {
  return <ChecklistAddScreen />;
}
