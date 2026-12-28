import type { Metadata } from 'next';
import { ChooseRolePage } from '@/features/school/choose-role-page';

export const metadata: Metadata = { title: 'Choose a role' };

export default function Page() {
  return <ChooseRolePage />;
}
