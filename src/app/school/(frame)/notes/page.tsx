import type { Metadata } from 'next';
import { NotesScreen } from '@/features/school/notes/notes-screen';

export const metadata: Metadata = { title: 'My Notes' };

export default function Page() {
  return <NotesScreen />;
}
